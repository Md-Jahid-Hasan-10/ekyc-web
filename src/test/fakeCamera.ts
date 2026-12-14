/**
 * A fake camera for the tests.
 *
 * <p><strong>WHY THIS EXISTS.</strong> jsdom has no {@code navigator.mediaDevices} and no
 * {@code getUserMedia}. Every step that opens the camera therefore renders with
 * {@code stream === null}, which disables its submit button — so a test that clicks the
 * button clicks nothing, and a test that "passes" is passing because the handler never
 * ran. That is the project's known false-negative trap, and it is exactly how the
 * face-match test was silently testing nothing.
 *
 * <p><strong>WHY THE STUB IS A STUB AND NOT A REAL CAMERA.</strong> A real camera cannot
 * be asserted on: the test would depend on the machine's hardware, and the frame that
 * comes back would be whatever was in front of the lens. What the tests actually need is
 * three things, and this provides exactly them:
 *
 * <ul>
 *   <li>{@code getUserMedia} resolves, so the step leaves the "camera unavailable" state
 *       and its submit button becomes enabled.</li>
 *   <li>The stream's tracks record that they were {@code stop()}ped, so a test can prove
 *       the camera light goes off — see {@link stoppedTracks}.</li>
 *   <li>The video element reports a size, so the capture path runs rather than returning
 *       early. See {@link stubVideoSize}.</li>
 * </ul>
 *
 * <p>What it deliberately does NOT provide is real pixels. The frame contents are the
 * canvas's own, and jsdom's canvas has no {@code getImageData} implementation — so any
 * test that needs actual pixels must supply its own {@code getContext}. The tests that
 * need this stub are testing the WIRING: that the camera is opened, that the stream is
 * stopped, and that the customer is told the right thing.
 */

/**
 * A stand-in for a {@code MediaStreamTrack}.
 *
 * <p>The only thing the hook does with a track is {@code stop()} it, so that is the only
 * thing this implements. It records that it was stopped, which is what
 * {@link FakeCamera.allStopped} reads.
 */
export interface FakeTrack {
  stop: () => void;
  /** Whether {@link stop} has been called on this track. */
  stopped: boolean;
}

/**
 * A stand-in for a {@code MediaStream}.
 */
export interface FakeStream {
  getTracks: () => FakeTrack[];
}

/**
 * The camera fake for a test.
 */
export interface FakeCamera {
  /** The stream that {@code getUserMedia} resolves with. */
  readonly stream: FakeStream;
  /** The tracks of that stream. */
  readonly tracks: FakeTrack[];
  /** How many times {@code getUserMedia} was called. */
  readonly callCount: () => number;
  /** The constraints {@code getUserMedia} was last called with. */
  readonly lastConstraints: () => MediaStreamConstraints | undefined;
  /** Whether any of the tracks has been stopped. */
  readonly anyStopped: () => boolean;
  /** Whether every track has been stopped. */
  readonly allStopped: () => boolean;
  /** Removes the fake from {@code navigator}. Call this in {@code afterEach}. */
  readonly restore: () => void;
}

/**
 * Installs a fake camera on {@code navigator.mediaDevices}.
 *
 * @returns the fake, so the test can assert on it
 */
export function installFakeCamera(): FakeCamera {
  const tracks: FakeTrack[] = [];

  const track: FakeTrack = {
    stopped: false,
    stop: () => {
      track.stopped = true;
    },
  };
  tracks.push(track);

  const stream: FakeStream = {
    getTracks: () => tracks,
  };

  let calls = 0;
  let constraints: MediaStreamConstraints | undefined;

  const original = (navigator as { mediaDevices?: unknown }).mediaDevices;

  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    writable: true,
    value: {
      getUserMedia: async (requested?: MediaStreamConstraints) => {
        calls += 1;
        constraints = requested;
        return stream as unknown as MediaStream;
      },
    },
  });

  return {
    stream,
    tracks,
    callCount: () => calls,
    lastConstraints: () => constraints,
    anyStopped: () => tracks.some((item) => item.stopped),
    allStopped: () => tracks.length > 0 && tracks.every((item) => item.stopped),
    restore: () => {
      if (original === undefined) {
        delete (navigator as { mediaDevices?: unknown }).mediaDevices;
      } else {
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          writable: true,
          value: original,
        });
      }
    },
  };
}

/**
 * Makes every {@code <video>} element report a non-zero size.
 *
 * <p><strong>WHY THIS IS NEEDED.</strong> The capture path bails out when
 * {@code videoWidth} or {@code videoHeight} is zero — jsdom sets both to zero — so
 * without this the capture never runs and the step never advances past the camera
 * screen. It is a property override rather than an assignment because jsdom defines the
 * size as a getter on the prototype.
 *
 * @param width the width to report
 * @param height the height to report
 */
export function stubVideoSize(width = 640, height = 480): void {
  const proto = window.HTMLVideoElement.prototype as unknown as {
    videoWidth: number;
    videoHeight: number;
    play: () => Promise<void>;
    paused: boolean;
  };

  Object.defineProperty(proto, 'videoWidth', {
    configurable: true,
    get: () => width,
  });

  Object.defineProperty(proto, 'videoHeight', {
    configurable: true,
    get: () => height,
  });

  // THE ELEMENT PLAYS.
  //
  // The hook plays the element explicitly, because a `srcObject` assigned to an
  // element that is already on screen does not start it playing -- and an element
  // that is not playing has no dimensions, so the capture grabs nothing.
  //
  // <p>jsdom's `play()` is not implemented: it reports a "Not implemented" error
  // through the virtual console on every call, which floods the test output with a
  // wall of red that has nothing to do with the test's subject. The stub makes the
  // element play the way a browser does, and the harness stays readable.
  Object.defineProperty(proto, 'play', {
    configurable: true,
    writable: true,
    value: () => Promise.resolve(),
  });

  Object.defineProperty(proto, 'paused', {
    configurable: true,
    get: () => false,
  });
}

/**
 * The pixels a stubbed canvas hands back.
 */
export interface StubPixels {
  /** The width of the image. */
  width: number;
  /** The height of the image. */
  height: number;
  /** The RGBA bytes. */
  data: Uint8ClampedArray;
}

/**
 * A stubbed 2D canvas context.
 */
export interface StubContext {
  drawImage: (...args: unknown[]) => void;
  getImageData: (x: number, y: number, width: number, height: number) => StubPixels;
  createImageData: (width: number, height: number) => StubPixels;
  putImageData: (pixels: StubPixels) => void;
  toBlob: (callback: (blob: Blob | null) => void, type?: string) => void;
}

/**
 * Installs a 2D canvas context that returns real, readable pixels.
 *
 * <p><strong>WHY THIS IS NEEDED.</strong> jsdom does not implement
 * {@code HTMLCanvasElement.prototype.getContext} — it throws "Not implemented". The
 * capture path calls it, so without a stub every capture throws and returns nothing. That
 * is not a failure the test notices: the capture is wrapped so it cannot break the step,
 * and the step advances anyway — but only because the capture silently did nothing. A
 * test asserting "the camera was opened" would pass while the capture was broken.
 *
 * <p><strong>WHY {@code toBlob} IS STUBBED ON THE ELEMENT AND NOT ONLY THE CONTEXT.</strong>
 * {@code toBlob} lives on the canvas ELEMENT, not on the 2D context, and jsdom does not
 * implement it either. The capture path encodes the frame with it, so without the
 * element-level stub the capture throws at the encoding step — after the quality
 * assessment has already run — and the step never advances. The stub has to be at both
 * levels for the capture to complete.
 *
 * <p><strong>WHY THE PIXELS ARE REAL AND NOT EMPTY.</strong> An all-zero frame is a
 * perfectly BLACK image, which the quality gate will (correctly) reject as TOO_DARK. A
 * test that wants the capture to SUCCEED therefore needs a frame that is not black, and
 * a test that wants it to FAIL needs one that is. The default here is a mid-grey frame —
 * bright enough to pass the "too dark" check, flat enough to pass the "too bright" one.
 *
 * @param paint the pixel painter, called with the width and height
 * @returns the function that removes the stub
 */
export function stubCanvas2d(
  paint: (width: number, height: number, data: Uint8ClampedArray) => void = defaultPaint,
): () => void {
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  const originalToBlob = HTMLCanvasElement.prototype.toBlob;

  /*
    The `this` parameter is NOT declared. TypeScript erases a declared `this`
    parameter at compile time, so `function (_this, contextId)` would bind
    `_this` to the FIRST real argument — the context id — and shift everything
    along. The result was a stub that compared the options object against '2d'
    and always returned null. The `this` is used from the function body instead.
  */
  HTMLCanvasElement.prototype.getContext = function getContext(
    contextId: string,
  ) {
    if (contextId !== '2d') {
      return null;
    }

    return {
      drawImage: () => {
        /* the stub has no real image to draw */
      },
      getImageData: (_x: number, _y: number, width: number, height: number) => {
        const data = new Uint8ClampedArray(width * height * 4);
        paint(width, height, data);
        return { width, height, data };
      },
      createImageData: (width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
      putImageData: () => {
        /* the stub keeps no image state */
      },
    } as unknown as StubContext;
  } as unknown as HTMLCanvasElement['getContext'];

  // The `this` parameter is not declared here either — see the note above.
  HTMLCanvasElement.prototype.toBlob = function toBlob(
    callback: (blob: Blob | null) => void,
  ) {
    callback(new Blob([new Uint8Array([0])], { type: 'image/png' }));
  };

  return () => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    HTMLCanvasElement.prototype.toBlob = originalToBlob;
  };
}

/**
 * The default painter: a flat mid-grey frame.
 */
function defaultPaint(_width: number, _height: number, data: Uint8ClampedArray): void {
  for (let index = 0; index < data.length; index += 4) {
    data[index] = 128;
    data[index + 1] = 128;
    data[index + 2] = 128;
    data[index + 3] = 255;
  }
}

/**
 * The tones of a synthetic identity document.
 */
export interface DocumentTones {
  /** The shade of the background the document is lying on. */
  background: number;
  /** The shade of the paper. */
  paper: number;
  /** The shade of the ink — the border and the text. */
  ink: number;
}

/**
 * Paints a synthetic identity document.
 *
 * <p><strong>WHY A DOCUMENT AND NOT A SQUARE OF GREY.</strong> The quality gate runs its
 * checks in a fixed order, and the framing check comes before the exposure check: a
 * document that is cut off cannot be fixed by better lighting, so the gate looks at the
 * framing first. A frame with no detectable quadrilateral therefore never reaches the
 * exposure check at all — it is reported as DOCUMENT_NOT_DETECTED, whatever its
 * brightness.
 *
 * <p>So a test that wants to exercise the exposure gate has to paint something the
 * detector will actually FIND: a bright rectangle with a dark outline, with text-like
 * rows inside it. That outline is what the edge detector latches onto, and its hull is
 * the quadrilateral the framing check then verifies.
 *
 * <p><strong>WHY THE LEVELS ARE WHAT THEY ARE.</strong> These are the levels that make
 * the synthetic frame behave like a real one — sharp enough to pass the blur check,
 * contrasty enough to pass the contrast check, and dark enough (at the low end) to fail
 * the exposure check. The values were chosen by running the real gate, not by guessing.
 */
export function paintDocument(
  tones: DocumentTones,
): (width: number, height: number, data: Uint8ClampedArray) => void {
  const x0 = 80;
  const y0 = 60;
  const x1 = 560;
  const y1 = 420;

  return (frameWidth: number, frameHeight: number, data: Uint8ClampedArray) => {
    for (let y = 0; y < frameHeight; y += 1) {
      for (let x = 0; x < frameWidth; x += 1) {
        let shade = tones.background;

        const inside = x >= x0 && x <= x1 && y >= y0 && y <= y1;
        const onBorder =
          inside &&
          (x <= x0 + 6 || x >= x1 - 6 || y <= y0 + 6 || y >= y1 - 6);

        if (onBorder) {
          shade = tones.ink;
        } else if (inside) {
          // Rows of "text", so the document carries high-frequency detail.
          const row = Math.floor((y - y0) / 12);
          const isText = row % 2 === 0 && (x - x0) % 9 < 5;
          shade = isText ? tones.ink : tones.paper;
        }

        const offset = (y * frameWidth + x) * 4;
        data[offset] = shade;
        data[offset + 1] = shade;
        data[offset + 2] = shade;
        data[offset + 3] = 255;
      }
    }
  };
}

/**
 * The tones of a synthetic document that is TOO DARK for the gate.
 *
 * <p>Sharp and contrasty enough to clear the blur and framing checks, and dark enough
 * that the mean luminance falls below {@code exposure.minMean}.
 */
export const DARK_DOCUMENT_TONES: DocumentTones = {
  background: 10,
  paper: 20,
  ink: 60,
};

/**
 * The tones of a synthetic document that PASSES the gate.
 */
export const GOOD_DOCUMENT_TONES: DocumentTones = {
  background: 20,
  paper: 30,
  ink: 90,
};

/**
 * The tones of a synthetic face.
 */
export interface FaceTones {
  /** The shade of the wall behind the customer. */
  background: number;
  /** The shade of the skin. */
  skin: number;
  /** The shade of the eyes and the mouth. */
  features: number;
}

/**
 * Paints a synthetic face.
 *
 * <p><strong>WHY THE STEP-LEVEL TESTS NEED A FACE AND NOT A DOCUMENT.</strong> The
 * document painter produces a rectangle with a dark outline, and the document detector
 * FINDS it — which is the whole point of that painter, and exactly what a selfie must
 * not be. A step-level test that painted a document and expected the FACE path would
 * pass even if the face path had been wired to the document path, because the document
 * path handles a document perfectly.
 *
 * <p>So the face painter draws an OVAL with eyes and a mouth — a shape the document
 * detector has no business finding, and a shape with enough high-frequency detail that
 * the blur check can tell a sharp face from a blurred one.
 *
 * <p><strong>AND WHY THE SHAPES ARE PROPORTIONED TO THE FRAME.</strong> The painter is
 * given the frame's own width and height, so the oval is centred in whatever frame the
 * camera reports rather than in a fixed 640 × 480. A painter with hard-coded
 * coordinates would draw an oval that falls partly outside a differently-shaped frame,
 * and the test would be measuring the frame's size rather than the face path.
 */
export function paintFace(
  tones: FaceTones,
): (width: number, height: number, data: Uint8ClampedArray) => void {
  return (frameWidth: number, frameHeight: number, data: Uint8ClampedArray) => {
    const centreX = frameWidth / 2;
    const centreY = frameHeight / 2;
    const radiusX = frameWidth * 0.22;
    const radiusY = frameHeight * 0.32;
    const eyeRadius = Math.max(3, Math.round(frameWidth * 0.011));

    for (let y = 0; y < frameHeight; y += 1) {
      for (let x = 0; x < frameWidth; x += 1) {
        const dx = (x - centreX) / radiusX;
        const dy = (y - centreY) / radiusY;

        let shade = tones.background;

        if (dx * dx + dy * dy <= 1) {
          shade = tones.skin;

          const leftEye = Math.hypot(
            x - (centreX - radiusX * 0.38),
            y - (centreY - radiusY * 0.22),
          );
          const rightEye = Math.hypot(
            x - (centreX + radiusX * 0.38),
            y - (centreY - radiusY * 0.22),
          );
          const mouth =
            Math.abs(y - (centreY + radiusY * 0.42)) < 3 &&
            Math.abs(x - centreX) < radiusX * 0.32;

          if (leftEye < eyeRadius || rightEye < eyeRadius || mouth) {
            shade = tones.features;
          }
        }

        const offset = (y * frameWidth + x) * 4;
        data[offset] = shade;
        data[offset + 1] = shade;
        data[offset + 2] = shade;
        data[offset + 3] = 255;
      }
    }
  };
}

/**
 * The tones of a synthetic face that PASSES the face gate.
 *
 * <p>Bright enough to clear the exposure floor, and detailed enough to clear the blur
 * floor — but an OVAL, so the document detector finds nothing.
 */
export const GOOD_FACE_TONES: FaceTones = {
  background: 90,
  skin: 200,
  features: 40,
};

/**
 * The tones of a synthetic face that is TOO DARK for the face gate.
 */
export const DARK_FACE_TONES: FaceTones = {
  background: 25,
  skin: 52,
  features: 12,
};

/**
 * The tones of a synthetic face that has TOO LITTLE CONTRAST for the face gate.
 *
 * <p><strong>WHY THIS EXISTS, AND WHY IT IS THE PROBE THE WORDING TESTS USE.</strong> The
 * document and the face vocabularies have to be told apart, and most of them cannot be:
 * the English "blurry" message is word-for-word the same for both, so a test that
 * asserts on it proves nothing about WHICH vocabulary was used.
 *
 * <p>The low-contrast pair can be told apart in BOTH languages:
 *
 * <ul>
 *   <li>the document says "The WRITING on the photo is not clear enough";</li>
 *   <li>the face says "YOUR FACE is not clear in the photo".</li>
 * </ul>
 *
 * <p>So a test that asserts on the face's wording is a test that can actually fail when
 * the wrong vocabulary is used.
 *
 * <p><strong>AND WHY IT FAILS ON CONTRAST ALONE.</strong> The background sits just below
 * the skin's shade, so the frame's spread collapses; and the features keep the sharpness
 * just above the blur floor, so the blur check does NOT fire first. The face therefore
 * reaches the contrast check and fails there — which is what makes it a probe of the
 * message and not of the ordering.
 */
export const LOW_CONTRAST_FACE_TONES: FaceTones = {
  background: 150,
  skin: 160,
  features: 40,
};
