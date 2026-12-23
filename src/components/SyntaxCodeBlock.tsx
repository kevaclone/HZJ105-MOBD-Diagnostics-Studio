import React from 'react';
import { FileLanguage } from '../types';

interface SyntaxCodeBlockProps {
  code: string;
  language: FileLanguage;
}

const CS_KEYWORDS = new Set([
  'using', 'namespace', 'public', 'private', 'protected', 'internal', 'static',
  'sealed', 'class', 'struct', 'enum', 'interface', 'void', 'bool', 'byte', 'sbyte',
  'char', 'short', 'ushort', 'int', 'uint', 'long', 'ulong', 'float', 'double',
  'string', 'object', 'var', 'const', 'readonly', 'volatile', 'new', 'return',
  'if', 'else', 'for', 'foreach', 'while', 'do', 'switch', 'case', 'default',
  'break', 'continue', 'try', 'catch', 'finally', 'throw', 'out', 'ref', 'in',
  'as', 'is', 'null', 'true', 'false', 'this', 'base', 'delegate', 'event', 'get', 'set',
]);

function renderCSharpLine(line: string): React.ReactNode {
  const commentIdx = line.indexOf('//');
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//')) {
    return <span className="text-slate-500 italic">{line}</span>;
  }

  let codePart = line;
  let commentPart = '';
  if (commentIdx > -1) {
    // Only split if not inside quotes
    let inStr = false;
    for (let i = 0; i < line.length - 1; i++) {
      if (line[i] === '"' && (i === 0 || line[i - 1] !== '\\')) inStr = !inStr;
      if (!inStr && line[i] === '/' && line[i + 1] === '/') {
        codePart = line.slice(0, i);
        commentPart = line.slice(i);
        break;
      }
    }
  }

  const tokens = codePart.split(/(\s+|@?"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|0x[0-9a-fA-F]+|\b\d+\b|[(){}[\].,;:+\-*/=<>!&|?])/g);
  return (
    <>
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (tok.startsWith('"') || tok.startsWith('@"') || tok.startsWith("'")) {
          return <span key={i} className="text-[#0f6b4b]">{tok}</span>;
        }
        if (/^0x[0-9a-fA-F]+$/.test(tok) || /^\d+$/.test(tok)) {
          return <span key={i} className="text-[#9a4a12]">{tok}</span>;
        }
        if (CS_KEYWORDS.has(tok)) {
          return <span key={i} className="text-[#1d4e6b] font-medium">{tok}</span>;
        }
        return <React.Fragment key={i}>{tok}</React.Fragment>;
      })}
      {commentPart && <span className="text-slate-500 italic">{commentPart}</span>}
    </>
  );
}

function renderXmlLine(line: string): React.ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('<!--')) {
    return <span className="text-slate-500 italic">{line}</span>;
  }
  const parts = line.split(/(<\/?[A-Za-z0-9_.:-]+|\/?>|"[^"]*")/g);
  return (
    <>
      {parts.map((p, i) => {
        if (!p) return null;
        if (p.startsWith('<') || p === '>' || p === '/>') {
          return <span key={i} className="text-[#1d4e6b] font-medium">{p}</span>;
        }
        if (p.startsWith('"') && p.endsWith('"')) {
          return <span key={i} className="text-[#0f6b4b]">{p}</span>;
        }
        return <React.Fragment key={i}>{p}</React.Fragment>;
      })}
    </>
  );
}

function renderLine(line: string, language: FileLanguage): React.ReactNode {
  if (language === 'csharp') return renderCSharpLine(line);
  if (language === 'xml') return renderXmlLine(line);
  if (language === 'batch') {
    const t = line.trimStart().toLowerCase();
    if (t.startsWith('rem ') || t.startsWith('::')) {
      return <span className="text-slate-500 italic">{line}</span>;
    }
    if (t.startsWith('@echo') || t.startsWith('echo ') || t.startsWith('set ') || t.startsWith('if ') || t.startsWith('copy ')) {
      return <span className="text-[#1d4e6b]">{line}</span>;
    }
    return line;
  }
  if (language === 'ini') {
    const t = line.trimStart();
    if (t.startsWith('[') && t.endsWith(']')) {
      return <span className="text-[#1d4e6b] font-medium">{line}</span>;
    }
    if (t.startsWith('#') || t.startsWith(';')) {
      return <span className="text-slate-500 italic">{line}</span>;
    }
    return line;
  }
  if (language === 'markdown') {
    const t = line.trimStart();
    if (t.startsWith('#')) return <span className="text-[#1d4e6b] font-semibold">{line}</span>;
    if (t.startsWith('```')) return <span className="text-slate-500">{line}</span>;
    return line;
  }
  return line;
}

export const SyntaxCodeBlock: React.FC<SyntaxCodeBlockProps> = ({ code, language }) => {
  const lines = code.replace(/\r\n/g, '\n').split('\n');

  return (
    <div className="code-scroll overflow-auto bg-[#fafbfc] font-mono text-[12.5px] leading-[1.6] text-ink max-h-[620px]">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, idx) => (
            <tr key={idx} className="hover:bg-[#f0f3f6]/70">
              <td className="select-none w-12 pr-4 pl-3 text-right text-ink-muted/70 tabular-nums align-top border-r border-border-hairline/70">
                {idx + 1}
              </td>
              <td className="pl-4 pr-6 whitespace-pre align-top">
                {line.length === 0 ? '\u00A0' : renderLine(line, language)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
