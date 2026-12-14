/**
 * What a capture is a photograph OF.
 *
 * <p><strong>WHY THIS EXISTS.</strong> The capture quality gate and the auto-crop are both
 * built for an identity DOCUMENT: the gate asks whether a document is fully inside the frame,
 * and the crop rectifies the detected document's corners onto a rectangle so the OCR reads it
 * square-on. Neither knows what it is looking at, so a selfie was being asked to look like a
 * card — and the card's landscape output size (1024 x 640) was being applied to the customer's
 * face, which stretched it.
 *
 * <p><strong>AND WHY IT IS A SEPARATE CONCEPT AND NOT A GUESS.</strong> The obvious shortcut is
 * to infer it from the camera: {@code facingMode: 'user'} means a face, {@code 'environment'}
 * means a document. That inference is wrong twice over. The liveness step also uses the FRONT
 * camera, so {@code 'user'} does not mean "document" is already false — and a selfie taken with
 * the back camera would be classified as a document and would get the crop and the document
 * wording back. The subject is therefore stated by the step that knows what it is photographing.
 *
 * <p><strong>WHY IT LIVES IN ITS OWN MODULE.</strong> Both the capture module (which decides
 * what a capture is) and the flow steps (which decide what they are photographing) need it, and
 * the flow steps must not import the capture module's internals to get it. A module of its own
 * has no imports at all, so neither side can end up in a cycle.
 */
export type CaptureSubject = 'DOCUMENT' | 'FACE';
