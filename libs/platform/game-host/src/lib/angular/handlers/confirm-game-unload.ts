/** Lets the browser ask for confirmation when Back leaves the app document. */
export function confirmGameUnload(event: BeforeUnloadEvent): void {
  event.preventDefault();
  event.returnValue = true;
}
