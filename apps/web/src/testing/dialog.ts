/** The test browser has `<dialog>`, but cannot open nor answer one. */
export function stubDialogs(): void {
  // Not there to spy on.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
    const answer = (event: Event) => {
      const button = (event.target as Element).closest('button');
      if (!button) return;
      event.preventDefault();
      this.removeEventListener('click', answer);
      this.open = false;
      this.returnValue = button.value;
      this.dispatchEvent(new Event('close'));
    };
    this.addEventListener('click', answer);
  };
}
