// Lightweight, XSS-safe Markdown-to-DOM renderer (no innerHTML)

function isSafeUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return false;
  if (url.startsWith('/') || url.startsWith('./') || url.startsWith('../')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function appendInline(parent, text) {
  const tokenRe = /(`[^`]+`|\[[^\]]+\]\([^)]+\)|\*\*\*[^*]+\*\*\*|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_)/g;
  let lastIndex = 0;
  let match;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      const code = document.createElement('code');
      code.textContent = token.slice(1, -1);
      parent.appendChild(code);
    } else if (token.startsWith('[')) {
      const closeBracket = token.indexOf('](');
      const label = token.slice(1, closeBracket);
      const url = token.slice(closeBracket + 2, -1).trim();
      if (isSafeUrl(url)) {
        const a = document.createElement('a');
        a.href = url;
        a.textContent = label;
        if (url.startsWith('http://') || url.startsWith('https://')) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        parent.appendChild(a);
      } else {
        parent.appendChild(document.createTextNode(label));
      }
    } else if (token.startsWith('***') && token.endsWith('***')) {
      const strong = document.createElement('strong');
      const em = document.createElement('em');
      em.textContent = token.slice(3, -3);
      strong.appendChild(em);
      parent.appendChild(strong);
    } else if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      const strong = document.createElement('strong');
      appendInline(strong, token.slice(2, -2));
      parent.appendChild(strong);
    } else if ((token.startsWith('*') && token.endsWith('*')) || (token.startsWith('_') && token.endsWith('_'))) {
      const em = document.createElement('em');
      appendInline(em, token.slice(1, -1));
      parent.appendChild(em);
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function isTableSeparator(line) {
  return /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?$/.test(line.trim());
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function parseListBlock(lines, startIndex) {
  const listRe = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
  const firstMatch = lines[startIndex].match(listRe);
  const rootOrdered = /\d+\./.test(firstMatch[2]);
  const rootList = document.createElement(rootOrdered ? 'ol' : 'ul');
  const stack = [{ indent: firstMatch[1].length, list: rootList, ordered: rootOrdered }];

  let i = startIndex;
  while (i < lines.length) {
    const m = lines[i].match(listRe);
    if (!m) break;

    const indent = m[1].length;
    const ordered = /\d+\./.test(m[2]);
    const content = m[3];

    while (stack.length > 1 && indent < stack[stack.length - 1].indent) {
      stack.pop();
    }

    if (indent > stack[stack.length - 1].indent) {
      const parentLi = stack[stack.length - 1].list.lastElementChild;
      if (parentLi) {
        const nested = document.createElement(ordered ? 'ol' : 'ul');
        parentLi.appendChild(nested);
        stack.push({ indent, list: nested, ordered });
      }
    }

    const li = document.createElement('li');
    appendInline(li, content);
    stack[stack.length - 1].list.appendChild(li);
    i += 1;
  }

  return { element: rootList, nextIndex: i };
}

export function renderMarkdown(rawText) {
  const frag = document.createDocumentFragment();
  const lines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const pre = document.createElement('pre');
      const code = document.createElement('code');
      code.textContent = codeLines.join('\n');
      pre.appendChild(code);
      frag.appendChild(pre);
      continue;
    }

    // Headings (H1 - H3)
    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const h = document.createElement(`h${level}`);
      appendInline(h, headingMatch[2].trim());
      frag.appendChild(h);
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      const bq = document.createElement('blockquote');
      appendInline(bq, quoteLines.join(' '));
      frag.appendChild(bq);
      continue;
    }

    // Table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const wrap = document.createElement('div');
      wrap.className = 'nl-ai-table-wrap';
      const table = document.createElement('table');

      const thead = document.createElement('thead');
      const headRow = document.createElement('tr');
      for (const cell of splitTableRow(line)) {
        const th = document.createElement('th');
        appendInline(th, cell);
        headRow.appendChild(th);
      }
      thead.appendChild(headRow);
      table.appendChild(thead);

      i += 2;
      const tbody = document.createElement('tbody');
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        const tr = document.createElement('tr');
        for (const cell of splitTableRow(lines[i])) {
          const td = document.createElement('td');
          appendInline(td, cell);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
        i += 1;
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      frag.appendChild(wrap);
      continue;
    }

    // Lists
    if (/^(\s*)([-*]|\d+\.)\s+/.test(line)) {
      const { element, nextIndex } = parseListBlock(lines, i);
      frag.appendChild(element);
      i = nextIndex;
      continue;
    }

    // Paragraph (with soft line breaks)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('>') &&
      !/^(\s*)([-*]|\d+\.)\s+/.test(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    const p = document.createElement('p');
    paraLines.forEach((pl, idx) => {
      if (idx > 0) p.appendChild(document.createElement('br'));
      appendInline(p, pl);
    });
    frag.appendChild(p);
  }

  return frag;
}
