export const TOAST_EVENT = 'checkgo:toast';
export const showToast = message => window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: message }));
