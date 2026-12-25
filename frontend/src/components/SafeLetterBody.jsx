import React, { useMemo } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import katexCss from 'katex/dist/katex.min.css?inline';

const CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; connect-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";

const components = {
  a: ({ href, children }) => <span>{children}{href ? ` (${href})` : ''}</span>,
  img: ({ alt }) => <span>{alt || '[이미지]'}</span>,
};

export default function SafeLetterBody({ content }) {
  const srcDoc = useMemo(() => {
    const body = renderToStaticMarkup(
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { trust: false }]]}
        components={components}
      >
        {String(content ?? '')}
      </Markdown>
    );
    return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<style>${katexCss}</style>
<style>
  html,body{margin:0;padding:0;background:#fff;color:#111;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Noto Sans KR',sans-serif;font-size:16px;line-height:1.7;}
  body{padding:16px;word-break:break-word;overflow-wrap:anywhere;}
  code,pre{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;background:#f6f8fa;border-radius:4px;}
  pre{padding:12px;overflow-x:auto;}
  code{padding:1px 4px;}
  table{border-collapse:collapse;}
  th,td{border:1px solid #d0d7de;padding:4px 8px;}
</style></head><body>${body}</body></html>`;
  }, [content]);

  return (
    <iframe
      title="letter-body"
      sandbox=""
      referrerPolicy="no-referrer"
      srcDoc={srcDoc}
      style={{ width: '100%', minHeight: 320, height: 420, border: '1px solid #e5e7eb', borderRadius: 8, background: '#fff' }}
    />
  );
}
