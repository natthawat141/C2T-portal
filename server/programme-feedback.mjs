// Normalise only the fields an approved member may submit.
export function feedbackInput(input) {
  if (
    !Number.isInteger(input?.rating) ||
    input.rating < 1 ||
    input.rating > 5 ||
    typeof input.comment !== "string" ||
    input.comment.length > 1000 ||
    typeof input.contactRequested !== "boolean"
  )
    return null;
  return {
    rating: input.rating,
    comment: input.comment.trim(),
    contactRequested: input.contactRequested,
  };
}

export function questionInput(input) {
  if (
    typeof input?.question !== "string" ||
    !input.question.trim() ||
    input.question.length > 1000 ||
    input.consent !== true ||
    typeof input.anonymous !== "boolean"
  )
    return null;
  return {
    question: input.question.trim(),
    anonymous: input.anonymous,
    consent: true,
  };
}
