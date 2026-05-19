// compiler/registry/templates/media/PdfViewer.tsx
// Template for: st.pdf (note: Streamlit uses st.download_button or st.file_uploader for PDF;
//                        this template handles any usage pattern that surfaces a PDF to the user)
// Skill: skill-media
// FSD Layer: widgets
// React Target: react-pdf paginated viewer with prev/next controls and loading spinner

import { useState, useRef, useCallback } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { Spinner } from '@nextui-org/react';
import 'react-pdf/dist/esm/Page/AnnotationLayer.css';
import 'react-pdf/dist/esm/Page/TextLayer.css';

// Set the PDF.js worker at module level — required by react-pdf v7+.
// Vite resolves the URL statically; do not move this inside the component.
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export interface PdfViewerProps {
  src: string;               // URL, base64 data URI, or File object path
  width?: number;            // Explicit pixel width; overridden by useContainerWidth
  useContainerWidth?: boolean;
  initialPage?: number;      // 1-indexed; defaults to 1
}

export function PdfViewer({ src, width, useContainerWidth = true, initialPage = 1 }: PdfViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState(initialPage);
  const [loadError, setLoadError] = useState<string | null>(null);

  const onDocumentLoadSuccess = useCallback(({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setLoadError(null);
    // Clamp initial page in case the PDF has fewer pages than requested
    setCurrentPage(p => Math.min(p, numPages));
  }, []);

  const onDocumentLoadError = useCallback((error: Error) => {
    setLoadError(`Failed to load PDF: ${error.message}`);
  }, []);

  // TODO: implement from skill-media.md
  // - useContainerWidth → pass containerRef.current?.offsetWidth to <Page width=...>
  // - Recompute page width on ResizeObserver for responsive reflow
  // - Show NextUI Spinner while numPages is null and no error
  // - Prev/next buttons disabled at page boundaries

  const pageWidth = useContainerWidth
    ? (containerRef.current?.offsetWidth ?? undefined)
    : width;

  const goToPrev = () => setCurrentPage(p => Math.max(1, p - 1));
  const goToNext = () => setCurrentPage(p => Math.min(numPages ?? 1, p + 1));

  if (loadError) {
    return (
      <div className="rounded-xl border border-danger/30 p-4 text-sm text-danger" role="alert">
        {loadError}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="flex flex-col items-center gap-3 w-full">
      <Document
        file={src}
        onLoadSuccess={onDocumentLoadSuccess}
        onLoadError={onDocumentLoadError}
        loading={
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" label="Loading PDF…" />
          </div>
        }
      >
        <Page
          pageNumber={currentPage}
          width={pageWidth}
          // renderTextLayer and renderAnnotationLayer are true by default in react-pdf v7;
          // their CSS is imported above
        />
      </Document>

      {/* Pagination controls — hidden until document is loaded */}
      {numPages !== null && (
        <div className="flex items-center gap-3 text-sm text-default-600">
          <button
            onClick={goToPrev}
            disabled={currentPage <= 1}
            aria-label="Previous page"
            className="rounded px-2 py-1 enabled:hover:bg-default-100 disabled:opacity-40"
          >
            &#8592; Prev
          </button>
          <span>
            Page <strong>{currentPage}</strong> of <strong>{numPages}</strong>
          </span>
          <button
            onClick={goToNext}
            disabled={currentPage >= numPages}
            aria-label="Next page"
            className="rounded px-2 py-1 enabled:hover:bg-default-100 disabled:opacity-40"
          >
            Next &#8594;
          </button>
        </div>
      )}
    </div>
  );
}
