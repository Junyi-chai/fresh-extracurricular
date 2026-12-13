(() => {
  const loader = document.currentScript;
  if (!loader?.src) return;

  const assetBase = new URL('.', loader.src);
  const localFile = window.location.protocol === 'file:';

  if (localFile) {
    for (const link of document.querySelectorAll('[data-file-href]')) {
      link.href = link.dataset.fileHref;
    }
  }

  const app = document.createElement('script');
  if (localFile) {
    app.src = new URL('app.local.js', assetBase).href;
  } else {
    app.type = 'module';
    app.src = new URL('app.mjs?v=2', assetBase).href;
  }
  document.head.append(app);
})();
