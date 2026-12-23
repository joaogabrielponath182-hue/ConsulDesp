/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  FileUp,
  Download,
  Trash2,
  RotateCw,
  GripVertical,
  ArrowLeft,
  ArrowRight,
  Stamp,
  Hash,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Files,
  Image as ImageIcon,
  Eye,
  Move
} from 'lucide-react';

// Configure pdf.js worker locally (no external CDN needed)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

interface PdfPageItem {
  id: string;
  fileId: string;
  fileName: string;
  kind: 'pdf' | 'image';
  pageIndex: number; // 0-based index within original PDF (0 for image)
  rotation: number; // extra clockwise rotation in degrees (0, 90, 180, 270)
  thumbnail: string; // data URL thumbnail
  width: number; // base width (at rotation=0)
  height: number; // base height (at rotation=0)
}

interface SourceFileData {
  id: string;
  name: string;
  kind: 'pdf' | 'image';
  bytes: Uint8Array;
  mimeType: string;
}

interface ConsulPdfSettings {
  protocolEnabled: boolean;
  protocolPrefix: string;
  protocolX: number; // 0..1 (left edge of text box)
  protocolY: number; // 0..1 (top edge of text box)
  protocolFontSize: number; // relative to A4 width (~595pt)
  protocolColor: '#000000' | '#1d4ed8' | '#b91c1c';
  protocolBold: boolean;
  protocolWhiteBg: boolean;
  stampEnabled: boolean;
  stampX: number; // 0..1 (center)
  stampY: number; // 0..1 (center)
  stampWidthPct: number; // 0.08..0.60 of page width
  stampOpacity: number; // 0.2..1
  stampAllPages: boolean;
  stampRemoveWhiteBg: boolean;
  stampThreshold: number; // 180..250
}

const SETTINGS_STORAGE_KEY = 'consulpdf_settings_v1';
const STAMP_STORAGE_KEY = 'consulpdf_stamp_v1';

const DEFAULT_SETTINGS: ConsulPdfSettings = {
  protocolEnabled: true,
  protocolPrefix: 'Processo nº ',
  protocolX: 0.56,
  protocolY: 0.035,
  protocolFontSize: 13,
  protocolColor: '#000000',
  protocolBold: true,
  protocolWhiteBg: true,
  stampEnabled: true,
  stampX: 0.5,
  stampY: 0.86,
  stampWidthPct: 0.28,
  stampOpacity: 0.95,
  stampAllPages: false,
  stampRemoveWhiteBg: true,
  stampThreshold: 225
};

const loadSettings = (): ConsulPdfSettings => {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

const hexToRgbTuple = (hex: string): [number, number, number] => {
  if (hex === '#1d4ed8') return [29 / 255, 78 / 255, 216 / 255];
  if (hex === '#b91c1c') return [185 / 255, 28 / 255, 28 / 255];
  return [0, 0, 0];
};

const processStampTransparency = (
  dataUrl: string,
  removeWhite: boolean,
  threshold: number
): Promise<string> => {
  return new Promise((resolve) => {
    if (!removeWhite) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imageData.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if (r >= threshold && g >= threshold && b >= threshold) {
            d[i + 3] = 0;
          } else if (r >= threshold - 25 && g >= threshold - 25 && b >= threshold - 25) {
            const avg = (r + g + b) / 3;
            const factor = Math.max(0, Math.min(1, (threshold - avg) / 25));
            d[i + 3] = Math.round(d[i + 3] * factor);
          }
        }
        ctx.putImageData(imageData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
};

const dataUrlToUint8Array = (dataUrl: string): Uint8Array => {
  const base64 = dataUrl.split(',')[1] || '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
};

export default function ConsulPDF() {
  const [pages, setPages] = useState<PdfPageItem[]>([]);
  const sourceFilesRef = useRef<Map<string, SourceFileData>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stampInputRef = useRef<HTMLInputElement>(null);

  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Page drag & reorder state
  const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
  const [dragOverPageId, setDragOverPageId] = useState<string | null>(null);

  // Overlay settings & content
  const [settings, setSettings] = useState<ConsulPdfSettings>(loadSettings);
  const [protocolNumber, setProtocolNumber] = useState('');
  const [outputFileName, setOutputFileName] = useState('');

  // Stamp image (raw original uploaded + processed with optional transparent background)
  const [rawStampDataUrl, setRawStampDataUrl] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STAMP_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [processedStampDataUrl, setProcessedStampDataUrl] = useState<string | null>(null);
  const [stampAspectRatio, setStampAspectRatio] = useState<number>(2.5);

  // High-res Page 1 preview state
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewAspect, setPreviewAspect] = useState<number>(595 / 842);
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const [draggingOverlay, setDraggingOverlay] = useState<'protocol' | 'stamp' | null>(null);

  const showToast = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast(prev => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  // Persist overlay settings locally
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  // Process stamp transparency whenever raw image or transparency options change
  useEffect(() => {
    let active = true;
    if (!rawStampDataUrl) {
      setProcessedStampDataUrl(null);
      return;
    }
    processStampTransparency(rawStampDataUrl, settings.stampRemoveWhiteBg, settings.stampThreshold).then(res => {
      if (!active) return;
      setProcessedStampDataUrl(res);
      const img = new Image();
      img.onload = () => {
        if (active && img.naturalHeight > 0) {
          setStampAspectRatio(img.naturalWidth / img.naturalHeight);
        }
      };
      img.src = res;
    });
    return () => {
      active = false;
    };
  }, [rawStampDataUrl, settings.stampRemoveWhiteBg, settings.stampThreshold]);

  // Render high-res preview of the FIRST page whenever pages[0] changes
  const firstPage = pages[0] || null;
  useEffect(() => {
    let cancelled = false;
    if (!firstPage) {
      setPreviewDataUrl(null);
      setPreviewAspect(595 / 842);
      return;
    }

    const renderFirstPage = async () => {
      const source = sourceFilesRef.current.get(firstPage.fileId);
      if (!source) return;

      if (source.kind === 'image') {
        const blob = new Blob([source.bytes], { type: source.mimeType || 'image/png' });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          if (cancelled) {
            URL.revokeObjectURL(url);
            return;
          }
          const isSwapped = firstPage.rotation % 180 !== 0;
          const a4W = 794;
          const a4H = 1123;
          const canvas = document.createElement('canvas');
          const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
          const effW = isSwapped ? img.naturalHeight : img.naturalWidth;
          const effH = isSwapped ? img.naturalWidth : img.naturalHeight;
          const isLandscape = effW > effH;
          canvas.width = isLandscape ? a4H : a4W;
          canvas.height = isLandscape ? a4W : a4H;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.save();
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate((firstPage.rotation * Math.PI) / 180);
            const pad = 24;
            const availW = (isSwapped ? canvas.height : canvas.width) - pad * 2;
            const availH = (isSwapped ? canvas.width : canvas.height) - pad * 2;
            let drawW = availW;
            let drawH = drawW / imgRatio;
            if (drawH > availH) {
              drawH = availH;
              drawW = drawH * imgRatio;
            }
            ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
            ctx.restore();
            setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.9));
            setPreviewAspect(canvas.width / canvas.height);
          }
          URL.revokeObjectURL(url);
        };
        img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
        return;
      }

      const loadingTask = pdfjsLib.getDocument({ data: source.bytes.slice() });
      try {
        const pdf = await loadingTask.promise;
        const page = await pdf.getPage(firstPage.pageIndex + 1);
        const totalRotation = (page.rotate + firstPage.rotation) % 360;
        const baseViewport = page.getViewport({ scale: 1, rotation: totalRotation });
        const targetWidth = 900;
        const scale = targetWidth / Math.max(1, baseViewport.width);
        const viewport = page.getViewport({ scale, rotation: totalRotation });

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          if (!cancelled) {
            setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.88));
            setPreviewAspect(viewport.width / viewport.height);
          }
        }
      } catch (err) {
        console.error('Erro ao renderizar prévia da página 1:', err);
      } finally {
        try {
          await loadingTask.destroy();
        } catch {
          // ignore cleanup errors
        }
      }
    };

    renderFirstPage();
    return () => {
      cancelled = true;
    };
  }, [firstPage?.id, firstPage?.rotation, firstPage?.fileId, firstPage?.pageIndex]);

  // Add PDF or Image files
  const handleAddFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter(f => {
      const lower = f.name.toLowerCase();
      return (
        f.type === 'application/pdf' ||
        lower.endsWith('.pdf') ||
        f.type.startsWith('image/') ||
        /\.(png|jpe?g|webp)$/i.test(lower)
      );
    });

    if (files.length === 0) {
      showToast('error', 'Selecione arquivos PDF ou imagens (PNG, JPG).');
      return;
    }

    setIsProcessing(true);
    const newPages: PdfPageItem[] = [];

    try {
      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const fileId = `f_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

        if (isPdf) {
          sourceFilesRef.current.set(fileId, {
            id: fileId,
            name: file.name,
            kind: 'pdf',
            bytes,
            mimeType: 'application/pdf'
          });

          const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
          try {
            const pdf = await loadingTask.promise;

            for (let i = 1; i <= pdf.numPages; i++) {
              const page = await pdf.getPage(i);
              const vpBase = page.getViewport({ scale: 1 });
              const thumbScale = 220 / Math.max(1, vpBase.width);
              const viewport = page.getViewport({ scale: thumbScale });

              const canvas = document.createElement('canvas');
              canvas.width = Math.round(viewport.width);
              canvas.height = Math.round(viewport.height);
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: ctx, viewport, canvas }).promise;
              }

              newPages.push({
                id: `p_${fileId}_${i - 1}`,
                fileId,
                fileName: file.name,
                kind: 'pdf',
                pageIndex: i - 1,
                rotation: 0,
                thumbnail: canvas.toDataURL('image/jpeg', 0.72),
                width: vpBase.width,
                height: vpBase.height
              });
            }
          } finally {
            try {
              await loadingTask.destroy();
            } catch {
              // ignore cleanup errors
            }
          }
        } else {
          const mimeType = file.type || (file.name.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
          sourceFilesRef.current.set(fileId, {
            id: fileId,
            name: file.name,
            kind: 'image',
            bytes,
            mimeType
          });

          const dataUrl = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.readAsDataURL(file);
          });

          newPages.push({
            id: `p_${fileId}_0`,
            fileId,
            fileName: file.name,
            kind: 'image',
            pageIndex: 0,
            rotation: 0,
            thumbnail: dataUrl,
            width: 595,
            height: 842
          });
        }
      }

      setPages(prev => [...prev, ...newPages]);
      showToast('success', `${newPages.length} ${newPages.length === 1 ? 'página adicionada' : 'páginas adicionadas'}.`);
    } catch (err) {
      console.error('Erro ao ler arquivo PDF/imagem:', err);
      showToast('error', 'Não foi possível ler um dos arquivos. Verifique se não está protegido por senha.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Drag-and-drop file handlers
  const handleDropZoneDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFiles(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleAddFiles(e.dataTransfer.files);
    }
  };

  // Upload stamp image
  const handleStampFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'Selecione uma imagem (PNG, JPG) do seu carimbo.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      // Resize stamp image to max 1000px wide so it fits comfortably in localStorage
      const img = new Image();
      img.onload = () => {
        const maxW = 1000;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxW) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const optimized = canvas.toDataURL('image/png');
          setRawStampDataUrl(optimized);
          setSettings(prev => ({ ...prev, stampEnabled: true }));
          try {
            localStorage.setItem(STAMP_STORAGE_KEY, optimized);
          } catch {
            showToast('info', 'Carimbo carregado (grande demais para salvar no navegador).');
          }
          showToast('success', 'Carimbo carregado e salvo neste navegador!');
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    if (stampInputRef.current) stampInputRef.current.value = '';
  };

  const handleRemoveStamp = () => {
    setRawStampDataUrl(null);
    setProcessedStampDataUrl(null);
    try {
      localStorage.removeItem(STAMP_STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast('info', 'Carimbo removido.');
  };

  // Page manipulation helpers
  const rotatePage = (id: string) => {
    setPages(prev => prev.map(p => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p)));
  };

  const deletePage = (id: string) => {
    setPages(prev => prev.filter(p => p.id !== id));
  };

  const movePage = (index: number, direction: -1 | 1) => {
    setPages(prev => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handlePageDrop = (targetId: string) => {
    if (!draggedPageId || draggedPageId === targetId) {
      setDraggedPageId(null);
      setDragOverPageId(null);
      return;
    }
    setPages(prev => {
      const fromIdx = prev.findIndex(p => p.id === draggedPageId);
      const toIdx = prev.findIndex(p => p.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setDraggedPageId(null);
    setDragOverPageId(null);
  };

  const handleClearAll = () => {
    setPages([]);
    sourceFilesRef.current.clear();
    setPreviewDataUrl(null);
    showToast('info', 'Lista de páginas limpa.');
  };

  // Interactive overlay dragging on Page 1 preview
  useEffect(() => {
    if (!draggingOverlay) return;

    const handleMove = (clientX: number, clientY: number) => {
      const container = previewContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const nx = Math.max(0.02, Math.min(0.95, (clientX - rect.left) / rect.width));
      const ny = Math.max(0.02, Math.min(0.96, (clientY - rect.top) / rect.height));

      if (draggingOverlay === 'protocol') {
        setSettings(prev => ({ ...prev, protocolX: Number(nx.toFixed(4)), protocolY: Number(ny.toFixed(4)) }));
      } else {
        setSettings(prev => ({ ...prev, stampX: Number(nx.toFixed(4)), stampY: Number(ny.toFixed(4)) }));
      }
    };

    const onMouseMove = (e: MouseEvent) => handleMove(e.clientX, e.clientY);
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        e.preventDefault();
        handleMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onUp = () => setDraggingOverlay(null);

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onUp);
    };
  }, [draggingOverlay]);

  // Compose & download final PDF using pdf-lib
  const handleExportPdf = async () => {
    if (pages.length === 0) {
      showToast('error', 'Adicione ao menos uma página antes de gerar o PDF.');
      return;
    }

    setIsExporting(true);
    try {
      const outPdf = await PDFDocument.create();
      const loadedSrcDocs = new Map<string, PDFDocument>();
      const fontRegular = await outPdf.embedFont(StandardFonts.Helvetica);
      const fontBold = await outPdf.embedFont(StandardFonts.HelveticaBold);

      // Prepare stamp image if enabled
      let embeddedStamp: Awaited<ReturnType<typeof outPdf.embedPng>> | null = null;
      if (settings.stampEnabled && processedStampDataUrl) {
        const stampBytes = dataUrlToUint8Array(processedStampDataUrl);
        embeddedStamp = await outPdf.embedPng(stampBytes);
      }

      const fullProtocolText = `${settings.protocolPrefix}${protocolNumber.trim()}`.trim();
      const shouldDrawProtocol = settings.protocolEnabled && protocolNumber.trim().length > 0;

      for (let i = 0; i < pages.length; i++) {
        const item = pages[i];
        const source = sourceFilesRef.current.get(item.fileId);
        if (!source) continue;

        const isFirst = i === 0;
        const drawProtoHere = isFirst && shouldDrawProtocol;
        const drawStampHere = !!embeddedStamp && (isFirst || settings.stampAllPages);

        let targetPage;

        if (source.kind === 'image') {
          let embeddedImg;
          if (source.mimeType === 'image/png') {
            embeddedImg = await outPdf.embedPng(source.bytes);
          } else if (source.mimeType === 'image/jpeg' || source.mimeType === 'image/jpg') {
            embeddedImg = await outPdf.embedJpg(source.bytes);
          } else {
            // Convert WEBP/other image to PNG via canvas
            const pngDataUrl = await new Promise<string>((resolve, reject) => {
              const blob = new Blob([source.bytes], { type: source.mimeType });
              const url = URL.createObjectURL(blob);
              const img = new Image();
              img.onload = () => {
                const c = document.createElement('canvas');
                c.width = img.naturalWidth;
                c.height = img.naturalHeight;
                c.getContext('2d')?.drawImage(img, 0, 0);
                URL.revokeObjectURL(url);
                resolve(c.toDataURL('image/png'));
              };
              img.onerror = (e) => {
                URL.revokeObjectURL(url);
                reject(e);
              };
              img.src = url;
            });
            embeddedImg = await outPdf.embedPng(dataUrlToUint8Array(pngDataUrl));
          }

          const isSwapped = item.rotation % 180 !== 0;
          const effW = isSwapped ? embeddedImg.height : embeddedImg.width;
          const effH = isSwapped ? embeddedImg.width : embeddedImg.height;
          const pageW = effW > effH ? 841.89 : 595.28;
          const pageH = effW > effH ? 595.28 : 841.89;
          targetPage = outPdf.addPage([pageW, pageH]);

          const pad = 18;
          const availW = (isSwapped ? pageH : pageW) - pad * 2;
          const availH = (isSwapped ? pageW : pageH) - pad * 2;
          const imgRatio = embeddedImg.width / Math.max(1, embeddedImg.height);
          let drawW = availW;
          let drawH = drawW / imgRatio;
          if (drawH > availH) {
            drawH = availH;
            drawW = drawH * imgRatio;
          }

          if (item.rotation === 0) {
            targetPage.drawImage(embeddedImg, {
              x: (pageW - drawW) / 2,
              y: (pageH - drawH) / 2,
              width: drawW,
              height: drawH
            });
          } else if (item.rotation === 90) {
            targetPage.drawImage(embeddedImg, {
              x: (pageW - drawH) / 2,
              y: (pageH + drawW) / 2,
              width: drawW,
              height: drawH,
              rotate: degrees(-90)
            });
          } else if (item.rotation === 180) {
            targetPage.drawImage(embeddedImg, {
              x: (pageW + drawW) / 2,
              y: (pageH + drawH) / 2,
              width: drawW,
              height: drawH,
              rotate: degrees(180)
            });
          } else {
            targetPage.drawImage(embeddedImg, {
              x: (pageW + drawH) / 2,
              y: (pageH - drawW) / 2,
              width: drawW,
              height: drawH,
              rotate: degrees(90)
            });
          }
        } else {
          let srcDoc = loadedSrcDocs.get(source.id);
          if (!srcDoc) {
            srcDoc = await PDFDocument.load(source.bytes, { ignoreEncryption: true });
            loadedSrcDocs.set(source.id, srcDoc);
          }

          const srcPage = srcDoc.getPage(item.pageIndex);
          const totalAngle = ((srcPage.getRotation().angle + item.rotation) % 360 + 360) % 360;

          if (!drawProtoHere && !drawStampHere) {
            const [copied] = await outPdf.copyPages(srcDoc, [item.pageIndex]);
            copied.setRotation(degrees(totalAngle));
            targetPage = outPdf.addPage(copied);
          } else if (totalAngle === 0) {
            const [copied] = await outPdf.copyPages(srcDoc, [item.pageIndex]);
            targetPage = outPdf.addPage(copied);
          } else {
            // Normalize rotated page into upright canvas so overlays appear right-side up
            const { width: origW, height: origH } = srcPage.getSize();
            const embedded = await outPdf.embedPage(srcPage);
            const isSwapped = totalAngle === 90 || totalAngle === 270;
            targetPage = outPdf.addPage([isSwapped ? origH : origW, isSwapped ? origW : origH]);

            if (totalAngle === 90) {
              targetPage.drawPage(embedded, {
                x: 0,
                y: origW,
                width: origW,
                height: origH,
                rotate: degrees(-90)
              });
            } else if (totalAngle === 180) {
              targetPage.drawPage(embedded, {
                x: origW,
                y: origH,
                width: origW,
                height: origH,
                rotate: degrees(180)
              });
            } else {
              targetPage.drawPage(embedded, {
                x: origH,
                y: 0,
                width: origW,
                height: origH,
                rotate: degrees(90)
              });
            }
          }
        }

        const { width: pw, height: ph } = targetPage.getSize();

        // Draw Protocol / Process number
        if (drawProtoHere && fullProtocolText) {
          const font = settings.protocolBold ? fontBold : fontRegular;
          const fontSize = (settings.protocolFontSize / 595.28) * pw;
          const textW = font.widthOfTextAtSize(fullProtocolText, fontSize);
          const padX = fontSize * 0.4;
          const padY = fontSize * 0.25;

          const tx = Math.max(4, Math.min(pw - textW - padX * 2 - 4, settings.protocolX * pw));
          const topY = settings.protocolY * ph;
          const ty = Math.max(padY + 2, ph - topY - fontSize - padY);

          if (settings.protocolWhiteBg) {
            targetPage.drawRectangle({
              x: tx,
              y: ty - padY,
              width: textW + padX * 2,
              height: fontSize + padY * 2,
              color: rgb(1, 1, 1),
              borderColor: rgb(0.85, 0.85, 0.85),
              borderWidth: 0.5
            });
          }

          const [r, g, b] = hexToRgbTuple(settings.protocolColor);
          targetPage.drawText(fullProtocolText, {
            x: tx + padX,
            y: ty,
            size: fontSize,
            font,
            color: rgb(r, g, b)
          });
        }

        // Draw Stamp Image
        if (drawStampHere && embeddedStamp) {
          const imgW = settings.stampWidthPct * pw;
          const imgH = imgW * (embeddedStamp.height / Math.max(1, embeddedStamp.width));
          const ix = settings.stampX * pw - imgW / 2;
          const iy = ph - settings.stampY * ph - imgH / 2;

          targetPage.drawImage(embeddedStamp, {
            x: ix,
            y: iy,
            width: imgW,
            height: imgH,
            opacity: settings.stampOpacity
          });
        }
      }

      const finalBytes = await outPdf.save();
      const blob = new Blob([finalBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      const safeProto = protocolNumber.trim().replace(/[^a-zA-Z0-9-_]/g, '_');
      const baseName = outputFileName.trim() || (safeProto ? `processo_${safeProto}` : 'consulpdf_unificado');
      const finalName = baseName.toLowerCase().endsWith('.pdf') ? baseName : `${baseName}.pdf`;

      const link = document.createElement('a');
      link.href = url;
      link.download = finalName;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      showToast('success', `PDF "${finalName}" gerado com sucesso!`);
    } catch (err) {
      console.error('Erro ao gerar PDF final:', err);
      showToast('error', 'Erro ao gerar o PDF final. Tente novamente.');
    } finally {
      setIsExporting(false);
    }
  };

  const displayProtocolText = `${settings.protocolPrefix}${protocolNumber.trim()}`;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-white uppercase font-sans flex items-center gap-2">
              <Files size={22} className="text-emerald-400" />
              ConsulPDF
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-400 border border-amber-500/30">
              Provisório
            </span>
          </div>
          <p className="text-slate-400 text-xs mt-1">
            Junte e reorganize PDFs ou imagens, adicione número do processo na 1ª página e aplique seu carimbo com assinatura. Tudo processado localmente no navegador.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pages.length > 0 && (
            <button
              type="button"
              onClick={handleClearAll}
              className="px-3 py-2 rounded-xl bg-slate-800/70 hover:bg-rose-950/40 text-slate-300 hover:text-rose-400 border border-slate-700 hover:border-rose-900/50 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Trash2 size={14} />
              Limpar Tudo
            </button>
          )}
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={pages.length === 0 || isExporting}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-emerald-950/30 transition-colors"
          >
            {isExporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
            {isExporting ? 'Gerando PDF...' : 'Baixar PDF Final'}
          </button>
        </div>
      </div>

      {/* Inline Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold ${
            toast.type === 'success'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
              : toast.type === 'error'
              ? 'bg-rose-950/40 border-rose-500/40 text-rose-300'
              : 'bg-blue-950/40 border-blue-500/40 text-blue-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 size={15} />
            ) : (
              <AlertCircle size={15} />
            )}
            <span>{toast.message}</span>
          </div>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 cursor-pointer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Drag & Drop File Uploader */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFiles(true);
        }}
        onDragLeave={() => setIsDraggingFiles(false)}
        onDrop={handleDropZoneDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center cursor-pointer transition-colors ${
          isDraggingFiles
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-slate-700 hover:border-emerald-500/60 bg-[#161B22]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,image/png,image/jpeg,image/webp,.pdf,.png,.jpg,.jpeg,.webp"
          onChange={(e) => e.target.files && handleAddFiles(e.target.files)}
          className="hidden"
        />
        <div className="flex flex-col items-center gap-2">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
            {isProcessing ? <Loader2 size={24} className="animate-spin" /> : <FileUp size={24} />}
          </div>
          <p className="text-sm font-bold text-white">
            {isProcessing
              ? 'Carregando páginas...'
              : 'Arraste seus PDFs ou imagens aqui (ou clique para selecionar)'}
          </p>
          <p className="text-xs text-slate-400">
            Suporta vários arquivos PDF, PNG e JPG de uma vez. Os arquivos não são enviados para nenhum servidor.
          </p>
        </div>
      </div>

      {/* Pages Grid (Reorder / Rotate / Delete) */}
      {pages.length > 0 && (
        <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Files size={16} className="text-emerald-400" />
              Ordem das Páginas ({pages.length})
            </h2>
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <GripVertical size={13} />
              Arraste os cartões ou use as setas para reorganizar
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {pages.map((page, index) => {
              const isFirst = index === 0;
              const isDragTarget = dragOverPageId === page.id && draggedPageId !== page.id;

              return (
                <div
                  key={page.id}
                  draggable
                  onDragStart={() => setDraggedPageId(page.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverPageId(page.id);
                  }}
                  onDragLeave={() => setDragOverPageId(prev => (prev === page.id ? null : prev))}
                  onDrop={(e) => {
                    e.preventDefault();
                    handlePageDrop(page.id);
                  }}
                  onDragEnd={() => {
                    setDraggedPageId(null);
                    setDragOverPageId(null);
                  }}
                  className={`rounded-xl bg-[#0F1115] border p-2 flex flex-col gap-2 cursor-grab active:cursor-grabbing transition-colors select-none ${
                    isDragTarget
                      ? 'border-emerald-400 ring-2 ring-emerald-500/30'
                      : isFirst
                      ? 'border-emerald-500/60'
                      : 'border-slate-800 hover:border-slate-600'
                  } ${draggedPageId === page.id ? 'opacity-40' : ''}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md font-mono ${
                        isFirst
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Pág. {index + 1}
                    </span>
                    <GripVertical size={13} className="text-slate-500" />
                  </div>

                  <div className="aspect-[210/297] w-full bg-white rounded-lg overflow-hidden flex items-center justify-center border border-slate-700/60">
                    <img
                      src={page.thumbnail}
                      alt={`Página ${index + 1}`}
                      className="max-w-full max-h-full object-contain transition-transform duration-150"
                      style={{ transform: `rotate(${page.rotation}deg)` }}
                      draggable={false}
                    />
                  </div>

                  <p className="text-[10px] text-slate-400 truncate" title={`${page.fileName} (pág. ${page.pageIndex + 1})`}>
                    {page.fileName} {page.kind === 'pdf' ? `(${page.pageIndex + 1})` : ''}
                  </p>

                  <div className="grid grid-cols-4 gap-1">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        movePage(index, -1);
                      }}
                      disabled={index === 0}
                      className="py-1 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                      title="Mover para esquerda"
                    >
                      <ArrowLeft size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        movePage(index, 1);
                      }}
                      disabled={index === pages.length - 1}
                      className="py-1 rounded-md bg-slate-800 hover:bg-slate-700 disabled:opacity-30 text-slate-200 flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                      title="Mover para direita"
                    >
                      <ArrowRight size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        rotatePage(page.id);
                      }}
                      className="py-1 rounded-md bg-slate-800 hover:bg-emerald-600/30 text-slate-200 hover:text-emerald-300 flex items-center justify-center cursor-pointer"
                      title="Girar 90°"
                    >
                      <RotateCw size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePage(page.id);
                      }}
                      className="py-1 rounded-md bg-slate-800 hover:bg-rose-950/60 text-slate-200 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                      title="Remover página"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Editor: Controls + Interactive Page 1 Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls */}
        <div className="lg:col-span-5 space-y-5">
          {/* Protocol Number Box */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Hash size={16} className="text-emerald-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Nº do Processo / Protocolo (1ª Pág.)
                </h3>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.protocolEnabled}
                  onChange={e => setSettings(prev => ({ ...prev, protocolEnabled: e.target.checked }))}
                  className="accent-emerald-500 cursor-pointer"
                />
                Ativo
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1 space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase block">Prefixo</label>
                <input
                  type="text"
                  value={settings.protocolPrefix}
                  onChange={e => setSettings(prev => ({ ...prev, protocolPrefix: e.target.value }))}
                  placeholder="Ex: Proc. "
                  className="w-full px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase block">Número</label>
                <input
                  type="text"
                  value={protocolNumber}
                  onChange={e => setProtocolNumber(e.target.value)}
                  placeholder="Ex: 2026/001234"
                  className="w-full px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs font-mono font-bold text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase flex justify-between">
                  <span>Tamanho</span>
                  <span className="font-mono text-emerald-400">{settings.protocolFontSize}px</span>
                </label>
                <input
                  type="range"
                  min={8}
                  max={28}
                  step={1}
                  value={settings.protocolFontSize}
                  onChange={e => setSettings(prev => ({ ...prev, protocolFontSize: Number(e.target.value) }))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase block">Cor</label>
                <div className="flex gap-1.5">
                  {[
                    { hex: '#000000' as const, label: 'Preto' },
                    { hex: '#1d4ed8' as const, label: 'Azul' },
                    { hex: '#b91c1c' as const, label: 'Verm.' }
                  ].map(c => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setSettings(prev => ({ ...prev, protocolColor: c.hex }))}
                      className={`flex-1 py-1.5 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                        settings.protocolColor === c.hex
                          ? 'border-emerald-400 bg-emerald-500/15 text-white'
                          : 'border-slate-800 bg-[#0F1115] text-slate-400 hover:text-white'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.protocolBold}
                  onChange={e => setSettings(prev => ({ ...prev, protocolBold: e.target.checked }))}
                  className="accent-emerald-500 cursor-pointer"
                />
                Negrito
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.protocolWhiteBg}
                  onChange={e => setSettings(prev => ({ ...prev, protocolWhiteBg: e.target.checked }))}
                  className="accent-emerald-500 cursor-pointer"
                />
                Etiqueta com fundo branco
              </label>
            </div>
          </div>

          {/* Stamp / Signature Box */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Stamp size={16} className="text-emerald-400" />
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  Carimbo com Assinatura
                </h3>
              </div>
              <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.stampEnabled}
                  onChange={e => setSettings(prev => ({ ...prev, stampEnabled: e.target.checked }))}
                  className="accent-emerald-500 cursor-pointer"
                />
                Ativo
              </label>
            </div>

            <input
              ref={stampInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
              onChange={handleStampFileChange}
              className="hidden"
            />

            {!rawStampDataUrl ? (
              <button
                type="button"
                onClick={() => stampInputRef.current?.click()}
                className="w-full py-5 border-2 border-dashed border-slate-700 hover:border-emerald-500/60 rounded-xl bg-[#0F1115] text-slate-300 hover:text-white flex flex-col items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ImageIcon size={20} className="text-emerald-400" />
                <span className="text-xs font-bold">Enviar imagem do carimbo/assinatura</span>
                <span className="text-[10px] text-slate-500">Fica salvo neste navegador para reutilizar sempre</span>
              </button>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-white border border-slate-300 flex items-center justify-center h-24 overflow-hidden">
                  <img
                    src={processedStampDataUrl || rawStampDataUrl}
                    alt="Carimbo salvo"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => stampInputRef.current?.click()}
                    className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Trocar Imagem
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveStamp}
                    className="px-3 py-1.5 rounded-lg bg-rose-950/30 hover:bg-rose-950/60 text-rose-400 text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    Remover
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase flex justify-between">
                      <span>Largura</span>
                      <span className="font-mono text-emerald-400">{Math.round(settings.stampWidthPct * 100)}%</span>
                    </label>
                    <input
                      type="range"
                      min={0.1}
                      max={0.65}
                      step={0.01}
                      value={settings.stampWidthPct}
                      onChange={e => setSettings(prev => ({ ...prev, stampWidthPct: Number(e.target.value) }))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase flex justify-between">
                      <span>Opacidade</span>
                      <span className="font-mono text-emerald-400">{Math.round(settings.stampOpacity * 100)}%</span>
                    </label>
                    <input
                      type="range"
                      min={0.25}
                      max={1}
                      step={0.05}
                      value={settings.stampOpacity}
                      onChange={e => setSettings(prev => ({ ...prev, stampOpacity: Number(e.target.value) }))}
                      className="w-full accent-emerald-500 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-2 text-[11px] text-slate-300 pt-1">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.stampRemoveWhiteBg}
                      onChange={e => setSettings(prev => ({ ...prev, stampRemoveWhiteBg: e.target.checked }))}
                      className="accent-emerald-500 cursor-pointer"
                    />
                    Remover fundo branco automaticamente (transparente)
                  </label>

                  {settings.stampRemoveWhiteBg && (
                    <div className="space-y-1 pl-5">
                      <label className="text-[10px] text-slate-400 flex justify-between">
                        <span>Sensibilidade da transparência</span>
                        <span className="font-mono">{settings.stampThreshold}</span>
                      </label>
                      <input
                        type="range"
                        min={160}
                        max={250}
                        step={5}
                        value={settings.stampThreshold}
                        onChange={e => setSettings(prev => ({ ...prev, stampThreshold: Number(e.target.value) }))}
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                    </div>
                  )}

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.stampAllPages}
                      onChange={e => setSettings(prev => ({ ...prev, stampAllPages: e.target.checked }))}
                      className="accent-emerald-500 cursor-pointer"
                    />
                    Aplicar carimbo em todas as páginas (desmarcado = só 1ª)
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Output Name Box */}
          <div className="bg-[#161B22] border border-slate-800 rounded-2xl p-5 space-y-3">
            <label className="text-xs font-bold text-white uppercase tracking-wider block">
              Nome do Arquivo Final
            </label>
            <input
              type="text"
              value={outputFileName}
              onChange={e => setOutputFileName(e.target.value)}
              placeholder={protocolNumber.trim() ? `processo_${protocolNumber.trim().replace(/[^a-zA-Z0-9-_]/g, '_')}.pdf` : 'consulpdf_unificado.pdf'}
              className="w-full px-3 py-2 bg-[#0F1115] border border-slate-800 rounded-xl text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={pages.length === 0 || isExporting}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {isExporting ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />}
              {isExporting ? 'Gerando PDF...' : 'Gerar e Baixar PDF Final'}
            </button>
          </div>
        </div>

        {/* Right Interactive Preview of Page 1 */}
        <div className="lg:col-span-7 bg-[#161B22] border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Eye size={15} className="text-emerald-400" />
              Prévia da 1ª Página
            </h3>
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Move size={12} className="text-emerald-400" />
              Arraste o protocolo e o carimbo direto sobre a folha
            </span>
          </div>

          <div className="flex justify-center bg-[#0F1115] rounded-xl p-4 border border-slate-800/80 overflow-hidden">
            <div
              ref={previewContainerRef}
              className="relative w-full max-w-[540px] bg-white shadow-xl rounded-sm overflow-hidden select-none"
              style={{ aspectRatio: String(previewAspect) }}
            >
              {previewDataUrl ? (
                <img
                  src={previewDataUrl}
                  alt="Prévia da página 1"
                  className="w-full h-full object-contain pointer-events-none"
                  draggable={false}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2 p-6 text-center">
                  <Files size={32} className="text-slate-300" />
                  <p className="text-xs font-semibold text-slate-500">
                    Envie um PDF ou imagem acima para visualizar a 1ª página aqui.
                  </p>
                </div>
              )}

              {/* Draggable Protocol Overlay */}
              {settings.protocolEnabled && (protocolNumber.trim() || !previewDataUrl) && (
                <div
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setDraggingOverlay('protocol');
                  }}
                  onTouchStart={() => setDraggingOverlay('protocol')}
                  style={{
                    left: `${settings.protocolX * 100}%`,
                    top: `${settings.protocolY * 100}%`,
                    color: settings.protocolColor,
                    fontWeight: settings.protocolBold ? 700 : 400,
                    fontSize: `${Math.max(8, (settings.protocolFontSize / 595.28) * 100 * 5.2)}px`,
                    lineHeight: 1.15
                  }}
                  className={`absolute cursor-move whitespace-nowrap px-1.5 py-0.5 rounded-[2px] border border-dashed ${
                    draggingOverlay === 'protocol'
                      ? 'border-emerald-500 ring-2 ring-emerald-400/50 z-20'
                      : 'border-emerald-500/60 hover:border-emerald-500 z-10'
                  } ${settings.protocolWhiteBg ? 'bg-white' : 'bg-transparent'}`}
                  title="Arraste para posicionar o número do processo"
                >
                  {protocolNumber.trim() ? displayProtocolText : `${settings.protocolPrefix}2026/000000`}
                </div>
              )}

              {/* Draggable Stamp Overlay */}
              {settings.stampEnabled && processedStampDataUrl && (
                <img
                  src={processedStampDataUrl}
                  alt="Carimbo"
                  draggable={false}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setDraggingOverlay('stamp');
                  }}
                  onTouchStart={() => setDraggingOverlay('stamp')}
                  style={{
                    left: `${settings.stampX * 100}%`,
                    top: `${settings.stampY * 100}%`,
                    width: `${settings.stampWidthPct * 100}%`,
                    transform: 'translate(-50%, -50%)',
                    opacity: settings.stampOpacity,
                    aspectRatio: String(stampAspectRatio)
                  }}
                  className={`absolute cursor-move object-contain border border-dashed rounded-sm ${
                    draggingOverlay === 'stamp'
                      ? 'border-emerald-500 ring-2 ring-emerald-400/50 z-20'
                      : 'border-emerald-500/60 hover:border-emerald-500 z-10'
                  }`}
                  title="Arraste para posicionar o carimbo"
                />
              )}
            </div>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-2 text-[10px] text-slate-500 font-mono">
            <span>
              Protocolo: X {Math.round(settings.protocolX * 100)}% • Y {Math.round(settings.protocolY * 100)}%
            </span>
            <span>
              Carimbo: X {Math.round(settings.stampX * 100)}% • Y {Math.round(settings.stampY * 100)}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
