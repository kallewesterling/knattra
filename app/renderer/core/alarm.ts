// Imported first. If the page cannot start, a blank window without a frame would explain nothing.
const tell = (): void => {
  if (document.body.dataset.ready) return;
  document.querySelector('#setup')!.replaceChildren(Object.assign(document.createElement('p'), {
    className: 'broken',
    textContent: window.knattra
      ? 'Knattra kunde inte starta. Troligen gick datorns 3D-grafik inte att öppna. Skriv vuxen för att avsluta.'
      : 'Knattra kunde inte starta. Webbläsaren behöver kunna visa 3D-grafik (WebGL). Prova en annan webbläsare.',
  }));
};
addEventListener('error', tell);
addEventListener('unhandledrejection', tell);
