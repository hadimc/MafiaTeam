export function errorPageHtml(serverUrl) {
  if (!/^https?:\/\//.test(serverUrl)) {
    throw new Error("server URL must be http or https");
  }
  const target = JSON.stringify(serverUrl);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Persian Mafia Unlimited</title>
  <style>
    body { font-family: -apple-system, sans-serif; background: #0e1420; color: #f4f1ea; margin: 0; min-height: 100vh; display: grid; place-items: center; }
    main { text-align: center; padding: 24px; max-width: 22rem; }
    button { margin-top: 16px; font: inherit; padding: 12px 18px; border: 0; border-radius: 999px; background: #f4f1ea; color: #0e1420; }
  </style>
</head>
<body>
  <main>
    <h1>Can’t reach Persian Mafia Unlimited</h1>
    <p lang="fa">شبهای مافیا نامحدود در دسترس نیست</p>
    <p>The app couldn’t load the server.</p>
    <button type="button" id="retry">Retry</button>
  </main>
  <script>
    document.getElementById("retry").addEventListener("click", function () {
      window.location.assign(${target});
    });
  </script>
</body>
</html>
`;
}

export function indexPageHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><title>Persian Mafia Unlimited</title></head>
<body><p>Persian Mafia Unlimited</p><p lang="fa">شبهای مافیا نامحدود</p></body>
</html>
`;
}
