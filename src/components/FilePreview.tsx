import React, { useMemo, useState, useEffect } from 'react';
import { VNode } from '../types';
import {
  buildImagePreviewSource,
  detectPreviewFileKind,
  parseCsvRows,
  parseVfsBinaryEnvelope,
  tryFormatJson
} from '../utils/filePreview';
import { formatByteSize } from '../utils/fileImport';
import {
  Braces,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  FileArchive,
  FileCode,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  WrapText,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';

interface FilePreviewProps {
  node: VNode;
  onClose: () => void;
  onOpenInEditor: (node: VNode) => void;
  onCopy: (node: VNode) => void;
  onDownload: (node: VNode) => void;
  copied?: boolean;
}

function sanitizeHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return trimmed;
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  return null;
}

function renderInlineMarkdown(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const tokenRe =
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${idx++}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="font-mono text-[11px] bg-neutral-900 text-indigo-300 px-1.5 py-0.5 rounded border border-neutral-800"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        <strong key={key} className="font-semibold text-neutral-50">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-b`)}
        </strong>
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        <del key={key} className="line-through text-neutral-500">
          {renderInlineMarkdown(token.slice(2, -2), `${key}-s`)}
        </del>
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className="italic text-neutral-200">
          {renderInlineMarkdown(token.slice(1, -1), `${key}-i`)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, rawUrl] = linkMatch;
        const safeUrl = sanitizeHref(rawUrl);
        if (safeUrl) {
          nodes.push(
            <a
              key={key}
              href={safeUrl}
              target={safeUrl.startsWith('#') ? undefined : '_blank'}
              rel={safeUrl.startsWith('#') ? undefined : 'noopener noreferrer'}
              className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2"
            >
              {label}
            </a>
          );
        } else {
          nodes.push(
            <span key={key} className="text-neutral-300">
              {label}
            </span>
          );
        }
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function MarkdownPreviewBody({ content }: { content: string }) {
  const blocks = useMemo(() => {
    const lines = content.split(/\r?\n/);
    const elements: React.ReactNode[] = [];
    let i = 0;
    let blockKey = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Blank line
      if (!line.trim()) {
        i++;
        continue;
      }

      // Fenced code block
      const fenceMatch = line.match(/^```([\w-]*)\s*$/);
      if (fenceMatch) {
        const lang = fenceMatch[1] || 'text';
        const codeLines: string[] = [];
        i++;
        while (i < lines.length && !/^```\s*$/.test(lines[i])) {
          codeLines.push(lines[i]);
          i++;
        }
        if (i < lines.length) i++;
        const k = `md-code-${blockKey++}`;
        elements.push(
          <div
            key={k}
            className="rounded-lg bg-neutral-950 border border-neutral-800 overflow-hidden my-2"
          >
            <div className="px-3 py-1 bg-neutral-900/90 border-b border-neutral-800 text-[10px] font-mono text-neutral-400">
              {lang}
            </div>
            <pre className="p-3 text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
              <code>{codeLines.join('\n')}</code>
            </pre>
          </div>
        );
        continue;
      }

      // Horizontal rule
      if (/^(\*{3,}|-{3,}|_{3,})\s*$/.test(line)) {
        elements.push(
          <hr key={`md-hr-${blockKey++}`} className="border-neutral-800 my-3" />
        );
        i++;
        continue;
      }

      // Heading
      const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
      if (headingMatch) {
        const level = headingMatch[1].length;
        const text = headingMatch[2];
        const k = `md-h-${blockKey++}`;
        const sizeClass =
          level === 1
            ? 'text-base font-bold text-neutral-50 border-b border-neutral-800 pb-1.5 mt-1 mb-2'
            : level === 2
            ? 'text-sm font-bold text-neutral-100 mt-3 mb-1.5'
            : 'text-xs font-semibold text-neutral-200 mt-2.5 mb-1';
        elements.push(
          <div key={k} className={sizeClass}>
            {renderInlineMarkdown(text, k)}
          </div>
        );
        i++;
        continue;
      }

      // Blockquote (clean full-hairline surface container, no thick left bar)
      if (line.trimStart().startsWith('>')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trimStart().startsWith('>')) {
          quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        const k = `md-q-${blockKey++}`;
        elements.push(
          <blockquote
            key={k}
            className="rounded-lg bg-neutral-900/70 border border-neutral-800 px-3 py-2 text-xs text-neutral-300 italic my-2 space-y-1"
          >
            {quoteLines.map((ql, idx) => (
              <p key={`${k}-${idx}`}>{renderInlineMarkdown(ql, `${k}-${idx}`)}</p>
            ))}
          </blockquote>
        );
        continue;
      }

      // GFM Pipe Table
      if (
        line.includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])
      ) {
        const parseRow = (r: string) =>
          r
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((cell) => cell.trim());

        const headers = parseRow(line);
        i += 2;
        const bodyRows: string[][] = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          bodyRows.push(parseRow(lines[i]));
          i++;
        }
        const k = `md-tbl-${blockKey++}`;
        elements.push(
          <div
            key={k}
            className="overflow-x-auto rounded-lg border border-neutral-800 my-2"
          >
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-neutral-900 border-b border-neutral-800 text-neutral-200">
                  {headers.map((h, hIdx) => (
                    <th key={hIdx} className="px-2.5 py-1.5 font-semibold">
                      {renderInlineMarkdown(h, `${k}-h-${hIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/70">
                {bodyRows.map((row, rIdx) => (
                  <tr key={rIdx} className="bg-neutral-950/60">
                    {headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-2.5 py-1.5 text-neutral-300">
                        {renderInlineMarkdown(row[cIdx] || '', `${k}-${rIdx}-${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        continue;
      }

      // Unordered / Task List
      if (/^\s*[-*+]\s+/.test(line)) {
        const items: { checked: boolean | null; text: string }[] = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          const itemRaw = lines[i].replace(/^\s*[-*+]\s+/, '');
          const taskMatch = itemRaw.match(/^\[( |x|X)\]\s+(.*)$/);
          if (taskMatch) {
            items.push({
              checked: taskMatch[1].toLowerCase() === 'x',
              text: taskMatch[2]
            });
          } else {
            items.push({ checked: null, text: itemRaw });
          }
          i++;
        }
        const k = `md-ul-${blockKey++}`;
        elements.push(
          <ul key={k} className="space-y-1.5 my-1.5 text-xs text-neutral-200">
            {items.map((item, idx) => (
              <li key={`${k}-${idx}`} className="flex items-start gap-2 leading-relaxed">
                {item.checked !== null ? (
                  <span
                    aria-label={item.checked ? 'Completed task' : 'Open task'}
                    className={`mt-0.5 w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 text-[10px] ${
                      item.checked
                        ? 'bg-emerald-950 border-emerald-600 text-emerald-300'
                        : 'bg-neutral-900 border-neutral-700 text-transparent'
                    }`}
                  >
                    {item.checked ? '✓' : ''}
                  </span>
                ) : (
                  <span className="text-neutral-500 select-none shrink-0 mt-[1px]">•</span>
                )}
                <span className={item.checked ? 'text-neutral-400 line-through' : ''}>
                  {renderInlineMarkdown(item.text, `${k}-${idx}`)}
                </span>
              </li>
            ))}
          </ul>
        );
        continue;
      }

      // Ordered List
      if (/^\s*\d+\.\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
          i++;
        }
        const k = `md-ol-${blockKey++}`;
        elements.push(
          <ol key={k} className="space-y-1 my-1.5 text-xs text-neutral-200 list-decimal pl-5">
            {items.map((item, idx) => (
              <li key={`${k}-${idx}`} className="leading-relaxed">
                {renderInlineMarkdown(item, `${k}-${idx}`)}
              </li>
            ))}
          </ol>
        );
        continue;
      }

      // Paragraph
      const paraLines: string[] = [line];
      i++;
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,6}\s|```|\s*[-*+]\s|\s*\d+\.\s|\s*>|(\*{3,}|-{3,}|_{3,})\s*$)/.test(
          lines[i]
        )
      ) {
        paraLines.push(lines[i]);
        i++;
      }
      const k = `md-p-${blockKey++}`;
      elements.push(
        <p key={k} className="text-xs text-neutral-200 leading-relaxed my-1.5">
          {renderInlineMarkdown(paraLines.join(' '), k)}
        </p>
      );
    }

    return elements;
  }, [content]);

  if (!content.trim()) {
    return (
      <div className="py-8 text-center text-xs text-neutral-500">
        This Markdown file is empty.
      </div>
    );
  }

  return <div className="p-3.5 space-y-1">{blocks}</div>;
}

function CodeLinesPreview({
  content,
  wrapLines
}: {
  content: string;
  wrapLines: boolean;
}) {
  const lines = useMemo(() => content.split(/\r?\n/), [content]);

  if (!content.length) {
    return (
      <div className="py-8 text-center text-xs text-neutral-500 font-mono">
        (empty file — 0 bytes)
      </div>
    );
  }

  return (
    <div className="font-mono text-[11px] leading-relaxed overflow-x-auto">
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, idx) => (
            <tr key={idx} className="hover:bg-neutral-900/50">
              <td className="select-none text-right pr-3 pl-2.5 py-[1px] text-neutral-600 tabular-nums border-r border-neutral-800/80 w-10 align-top">
                {idx + 1}
              </td>
              <td
                className={`pl-3 pr-3 py-[1px] text-neutral-200 ${
                  wrapLines ? 'whitespace-pre-wrap break-words' : 'whitespace-pre'
                }`}
              >
                {line || ' '}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function FilePreview({
  node,
  onClose,
  onOpenInEditor,
  onCopy,
  onDownload,
  copied = false
}: FilePreviewProps) {
  const content = node.content || '';
  const meta = useMemo(
    () => detectPreviewFileKind(node.name, content),
    [node.name, content]
  );

  const supportsRenderedToggle =
    meta.kind === 'markdown' || meta.kind === 'json' || meta.kind === 'csv';

  const [viewMode, setViewMode] = useState<'rendered' | 'raw'>('rendered');
  const [wrapLines, setWrapLines] = useState(true);
  const [imageZoom, setImageZoom] = useState<'fit' | number>('fit');
  const [imageDimensions, setImageDimensions] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const [imageError, setImageError] = useState(false);

  // Reset preview controls whenever switching to a different file
  useEffect(() => {
    setViewMode('rendered');
    setImageZoom('fit');
    setImageDimensions(null);
    setImageError(false);
  }, [node.path]);

  const imageSource = useMemo(() => {
    if (meta.kind !== 'image') return null;
    return buildImagePreviewSource(node.name, content);
  }, [meta.kind, node.name, content]);

  const jsonResult = useMemo(() => {
    if (meta.kind !== 'json') return null;
    return tryFormatJson(content);
  }, [meta.kind, content]);

  const csvResult = useMemo(() => {
    if (meta.kind !== 'csv') return null;
    return parseCsvRows(content, meta.extension === 'tsv' ? '\t' : ',');
  }, [meta.kind, meta.extension, content]);

  const binaryEnvelope = useMemo(
    () => parseVfsBinaryEnvelope(content),
    [content]
  );

  const renderTypeIcon = () => {
    switch (meta.kind) {
      case 'image':
        return <ImageIcon size={15} className="text-emerald-400 shrink-0" />;
      case 'markdown':
        return <FileText size={15} className="text-sky-400 shrink-0" />;
      case 'json':
        return <Braces size={15} className="text-amber-400 shrink-0" />;
      case 'csv':
        return <FileSpreadsheet size={15} className="text-emerald-400 shrink-0" />;
      case 'code':
        return <FileCode size={15} className="text-indigo-400 shrink-0" />;
      case 'binary':
        return <FileArchive size={15} className="text-neutral-400 shrink-0" />;
      default:
        return <FileText size={15} className="text-neutral-300 shrink-0" />;
    }
  };

  return (
    <section
      id="file-explorer-preview-pane"
      aria-label={`Read-only preview of ${node.name}`}
      className="bg-neutral-950 border border-neutral-800 rounded-xl overflow-hidden flex flex-col shrink-0 shadow-sm"
    >
      {/* Header: Title, unboxed metadata, and Close */}
      <div className="px-3.5 py-2.5 bg-neutral-900/90 border-b border-neutral-800 flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center space-x-2 min-w-0">
            {renderTypeIcon()}
            <h4
              className="text-xs font-semibold text-neutral-100 truncate font-mono"
              title={node.path}
            >
              {node.name}
            </h4>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-400 tabular-nums">
            <span>{meta.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{formatByteSize(meta.byteSize)}</span>
            {meta.kind !== 'image' && meta.kind !== 'binary' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  {meta.lineCount} {meta.lineCount === 1 ? 'line' : 'lines'}
                </span>
              </>
            )}
            {meta.kind === 'image' && imageDimensions && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  {imageDimensions.width} × {imageDimensions.height} px
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="text-neutral-300 inline-flex items-center gap-1">
              <Eye size={11} className="text-indigo-400" />
              <span>Read-only preview</span>
            </span>
          </div>
        </div>

        <button
          type="button"
          id="preview-close-btn"
          onClick={onClose}
          className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
          title="Close preview"
          aria-label="Close preview"
        >
          <X size={14} />
        </button>
      </div>

      {/* Action Toolbar */}
      <div className="px-3 py-2 bg-neutral-900/50 border-b border-neutral-800/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {supportsRenderedToggle && (
            <div className="flex items-center p-0.5 bg-neutral-950 border border-neutral-800 rounded-lg">
              <button
                type="button"
                id="preview-mode-rendered-btn"
                onClick={() => setViewMode('rendered')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'rendered'
                    ? 'bg-neutral-800 text-neutral-100'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {meta.kind === 'json'
                  ? 'Formatted'
                  : meta.kind === 'csv'
                  ? 'Table'
                  : 'Rendered'}
              </button>
              <button
                type="button"
                id="preview-mode-raw-btn"
                onClick={() => setViewMode('raw')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'raw'
                    ? 'bg-neutral-800 text-neutral-100'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Raw
              </button>
            </div>
          )}

          {meta.kind === 'image' && imageSource?.src && !imageError && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setImageZoom((z) =>
                    z === 'fit' ? 75 : Math.max(25, z - 25)
                  )
                }
                className="p-1.5 rounded-md bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 cursor-pointer"
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut size={12} />
              </button>
              <button
                type="button"
                onClick={() => setImageZoom((z) => (z === 'fit' ? 100 : 'fit'))}
                className="px-2 py-1 rounded-md bg-neutral-900 hover:bg-neutral-800 text-neutral-200 border border-neutral-800 text-[11px] font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
                title="Toggle Fit / 100%"
              >
                {imageZoom === 'fit' ? 'Fit' : `${imageZoom}%`}
              </button>
              <button
                type="button"
                onClick={() =>
                  setImageZoom((z) =>
                    z === 'fit' ? 125 : Math.min(300, z + 25)
                  )
                }
                className="p-1.5 rounded-md bg-neutral-900 hover:bg-neutral-800 text-neutral-300 border border-neutral-800 cursor-pointer"
                title="Zoom in"
                aria-label="Zoom in"
              >
                <ZoomIn size={12} />
              </button>
            </div>
          )}

          {(meta.kind === 'code' ||
            meta.kind === 'text' ||
            (supportsRenderedToggle && viewMode === 'raw')) && (
            <button
              type="button"
              id="preview-wrap-toggle-btn"
              onClick={() => setWrapLines((w) => !w)}
              className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                wrapLines
                  ? 'bg-neutral-800 text-neutral-100 border-neutral-700'
                  : 'bg-neutral-950 text-neutral-400 hover:text-neutral-200 border-neutral-800'
              }`}
              title="Toggle line wrapping"
            >
              <WrapText size={11} />
              <span>Wrap</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {meta.kind !== 'binary' && (
            <button
              type="button"
              id="preview-copy-btn"
              onClick={() => onCopy(node)}
              className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Copy file contents"
            >
              {copied ? (
                <Check size={12} className="text-emerald-400" />
              ) : (
                <Copy size={12} />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
          <button
            type="button"
            id="preview-download-btn"
            onClick={() => onDownload(node)}
            className="px-2.5 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-neutral-700 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            title="Download file"
          >
            <Download size={12} />
            <span>Download</span>
          </button>
          <button
            type="button"
            id="preview-open-editor-btn"
            onClick={() => onOpenInEditor(node)}
            className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            title="Open this file in the full GUI editor"
          >
            <Edit3 size={12} />
            <span>Open in Editor</span>
          </button>
        </div>
      </div>

      {/* Scrollable Preview Content Viewport */}
      <div className="max-h-[300px] sm:max-h-[340px] overflow-auto bg-[#0b0b0e]">
        {meta.kind === 'image' ? (
          imageSource?.src && !imageError ? (
            <div
              className="p-4 min-h-[160px] flex items-center justify-center"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #141418 25%, transparent 25%), linear-gradient(-45deg, #141418 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #141418 75%), linear-gradient(-45deg, transparent 75%, #141418 75%)',
                backgroundSize: '16px 16px',
                backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0px'
              }}
            >
              <img
                src={imageSource.src}
                alt={node.name}
                referrerPolicy="no-referrer"
                onLoad={(e) => {
                  const target = e.currentTarget;
                  if (target.naturalWidth && target.naturalHeight) {
                    setImageDimensions({
                      width: target.naturalWidth,
                      height: target.naturalHeight
                    });
                  }
                }}
                onError={() => setImageError(true)}
                className={
                  imageZoom === 'fit'
                    ? 'max-w-full max-h-[260px] object-contain rounded border border-neutral-800/80 shadow-md'
                    : 'max-w-none rounded border border-neutral-800/80 shadow-md'
                }
                style={
                  imageZoom === 'fit'
                    ? undefined
                    : imageDimensions
                    ? {
                        width: `${Math.round(
                          (imageDimensions.width * imageZoom) / 100
                        )}px`,
                        height: `${Math.round(
                          (imageDimensions.height * imageZoom) / 100
                        )}px`
                      }
                    : { transform: `scale(${imageZoom / 100})` }
                }
              />
            </div>
          ) : (
            <div className="p-6 flex flex-col items-center justify-center text-center space-y-2 bg-neutral-950">
              <div className="w-10 h-10 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400">
                <ImageIcon size={18} />
              </div>
              <div className="text-xs font-medium text-neutral-200">
                Unable to render image preview
              </div>
              <p className="text-[11px] text-neutral-400 max-w-xs">
                {imageSource?.error ||
                  'The file payload could not be decoded as a browser-supported image.'}
              </p>
            </div>
          )
        ) : meta.kind === 'markdown' ? (
          viewMode === 'rendered' ? (
            <MarkdownPreviewBody content={content} />
          ) : (
            <CodeLinesPreview content={content} wrapLines={wrapLines} />
          )
        ) : meta.kind === 'json' ? (
          viewMode === 'rendered' ? (
            jsonResult?.ok ? (
              <CodeLinesPreview
                content={jsonResult.formatted}
                wrapLines={wrapLines}
              />
            ) : (
              <div className="space-y-2 p-3">
                <div className="text-[11px] font-mono text-amber-300 bg-amber-950/50 border border-amber-800/60 rounded-lg px-2.5 py-1.5">
                  JSON parse warning: {jsonResult?.error}
                </div>
                <CodeLinesPreview content={content} wrapLines={wrapLines} />
              </div>
            )
          ) : (
            <CodeLinesPreview content={content} wrapLines={wrapLines} />
          )
        ) : meta.kind === 'csv' ? (
          viewMode === 'rendered' && csvResult && csvResult.headers.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono border-collapse tabular-nums">
                <thead>
                  <tr className="bg-neutral-900 border-b border-neutral-800 text-neutral-200">
                    {csvResult.headers.map((header, idx) => (
                      <th
                        key={idx}
                        className="px-3 py-2 font-semibold whitespace-nowrap"
                      >
                        {header || `col_${idx + 1}`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-900">
                  {csvResult.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-neutral-900/50">
                      {csvResult.headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-3 py-1.5 text-neutral-300 whitespace-nowrap"
                        >
                          {row[cIdx] ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {csvResult.truncated && (
                <div className="px-3 py-1.5 text-[11px] text-neutral-400 border-t border-neutral-800 bg-neutral-900/50">
                  Showing first 100 rows. Switch to Raw or Open in Editor to inspect all lines.
                </div>
              )}
            </div>
          ) : (
            <CodeLinesPreview content={content} wrapLines={wrapLines} />
          )
        ) : meta.kind === 'binary' ? (
          <div className="p-4 space-y-3 text-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-neutral-900 border border-neutral-800 flex items-center justify-center text-neutral-400 shrink-0">
                <FileArchive size={16} />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="font-medium text-neutral-200">
                  Binary File ({meta.mimeType})
                </div>
                <div className="text-[11px] text-neutral-400 tabular-nums">
                  {binaryEnvelope.isEnvelope
                    ? `Stored as iSH Base64 binary envelope · ${formatByteSize(meta.byteSize)}`
                    : `Binary payload · ${formatByteSize(meta.byteSize)}`}
                </div>
              </div>
            </div>
            {binaryEnvelope.isEnvelope && binaryEnvelope.base64Payload && (
              <div className="p-2.5 rounded-lg bg-neutral-900/70 border border-neutral-800 font-mono text-[10px] text-neutral-400 break-all">
                {binaryEnvelope.base64Payload.slice(0, 180)}
                {binaryEnvelope.base64Payload.length > 180 ? '…' : ''}
              </div>
            )}
          </div>
        ) : (
          <CodeLinesPreview content={content} wrapLines={wrapLines} />
        )}
      </div>
    </section>
  );
}
