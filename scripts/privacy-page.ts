// Writes docs/privacidade/index.html, the public privacy page asked for by
// Google Play, from the same text the app shows (src/lib/legal.ts).
// Run after changing the terms:  npx -y tsx scripts/privacy-page.ts
import { mkdirSync, writeFileSync } from 'node:fs';
import { clinic } from '../src/lib/clinic';
import { TERMS_SECTIONS, TERMS_VERSION } from '../src/lib/legal';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const sections = TERMS_SECTIONS.map((s) => `    <section>\n      <h2>${esc(s.title)}</h2>\n      <p>${esc(s.body)}</p>\n    </section>`).join('\n');
const contact = [clinic.email ? `e-mail <a href="mailto:${esc(clinic.email)}">${esc(clinic.email)}</a>` : '', clinic.whatsapp ? `WhatsApp <a href="https://wa.me/${esc(clinic.whatsapp)}">+${esc(clinic.whatsapp)}</a>` : '']
  .filter(Boolean)
  .join(' ou ');

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Ritmo · Termos de uso e política de privacidade</title>
  <meta name="description" content="Termos de uso e política de privacidade do app Ritmo, dos pacientes de ${esc(clinic.doctorName)}.">
  <style>
    :root { color-scheme: light; }
    body { margin: 0; font: 17px/1.6 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #2B1E1F; background: #FBF7F6; }
    header { background: #9E1B2D; color: #fff; padding: 40px 24px 32px; }
    header p { margin: 4px 0 0; opacity: .85; }
    h1 { margin: 0; font-size: 28px; line-height: 1.2; }
    main { max-width: 720px; margin: 0 auto; padding: 8px 24px 48px; }
    h2 { font-size: 19px; margin: 28px 0 6px; color: #9E1B2D; }
    p { margin: 0; }
    footer { margin-top: 36px; font-size: 14px; color: #6B6262; }
    a { color: #9E1B2D; }
  </style>
</head>
<body>
  <header>
    <div style="max-width:720px;margin:0 auto">
      <h1>Termos de uso e política de privacidade</h1>
      <p>Ritmo · ${esc(clinic.doctorName)} · ${esc(clinic.specialty)} · ${esc(clinic.crm)} · RQE ${esc(clinic.rqe)}</p>
    </div>
  </header>
  <main>
${sections}
    <section>
      <h2>Contato</h2>
      <p>Para dúvidas sobre seus dados ou para pedir a exclusão da conta, fale com o consultório${contact ? `: ${contact}` : ''}. Você também pode apagar a conta e todos os dados dentro do app, em Privacidade e dados.</p>
    </section>
    <footer>Versão ${esc(TERMS_VERSION)}. O Ritmo não substitui a consulta médica. Em emergência, ligue 192 (SAMU).</footer>
  </main>
</body>
</html>
`;

mkdirSync('docs/privacidade', { recursive: true });
writeFileSync('docs/privacidade/index.html', html);
console.log('docs/privacidade/index.html', html.length, 'bytes');
