/** Plain sentences for what happened to a booking. `who` is the person who did it, or "You". */
const SENTENCES = {
  requested: (who) => `${who} requested this time`,
  accepted: (who) => `${who} accepted the booking`,
  declined: (who) => `${who} declined the request`,
  cancelled: (who) => `${who} cancelled the booking`,
  completed: (who) => `${who} marked the job as completed`,
  rescheduled: (who) => `${who} asked for a new time`,
  reviewed: (who) => `${who} left a review`,
  replied: (who) => `${who} replied to the review`,
  message: (who) => `${who} sent a message`,
};
export const describeEvent = (kind, who) => SENTENCES[kind](who);
