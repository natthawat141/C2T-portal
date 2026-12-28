// No connected Workspace routes or services in the public sample.
export const officeMode = false;
function unavailable() {
  throw new Error("Connected Workspace is unavailable in the sample.");
}
export {
  unavailable as default,
  unavailable as OfficeChatPage,
  unavailable as OfficeNotices,
  unavailable as officeRequest,
  unavailable as loadOfficeMember,
  unavailable as postOfficeMember,
  unavailable as subscribeOfficeNotices,
  unavailable as memberGuide,
};
