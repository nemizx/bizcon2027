import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  BadgeCanvasConfig,
  BadgeLayerElement,
  BadgeTemplate,
} from '../types/bizcon';
import {
  DelegateBadgeData,
  renderBadgeToCanvas,
} from '../utils/badgeCanvasRenderer';
import {
  Save,
  Undo2,
  Redo2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Upload,
  Plus,
  CheckCircle2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';

interface BadgeStudioEditorProps {
  authToken: string;
  activeTemplate: BadgeTemplate;
  onTemplateSaved: () => void;
}

const SAMPLE_DELEGATE: DelegateBadgeData = {
  full_name: 'ADITYA MAHESHWARI',
  company: 'Mahesh Industrial Precision Ltd',
  designation: 'Managing Director',
  city: 'Pune',
  state: 'Maharashtra',
  category_name: 'Member',
  registration_number: 'MIG27-1001',
  profile_image_data: '',
};

export const BadgeStudioEditor: React.FC<BadgeStudioEditorProps> = ({
  authToken,
  activeTemplate,
  onTemplateSaved,
}) => {
  const [templates, setTemplates] = useState<BadgeTemplate[]>([activeTemplate]);
  const [currentTpl, setCurrentTpl] = useState<BadgeTemplate>(activeTemplate);
  const [format, setFormat] = useState<'SQUARE' | 'PORTRAIT'>('SQUARE');
  const [selectedElementId, setSelectedElementId] = useState<string | null>(
    activeTemplate.square_config.elements[0]?.id || null
  );
  const [zoom, setZoom] = useState<number>(0.42);
  const [showGuides, setShowGuides] = useState<boolean>(true);

  // Undo / Redo History Stacks
  const [history, setHistory] = useState<BadgeTemplate[]>([activeTemplate]);
  const [historyIdx, setHistoryIdx] = useState<number>(0);

  // Dragging state on canvas
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    isDragging: boolean;
    elementId: string | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    isDragging: false,
    elementId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  const [saving, setSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<string>('');

  const fetchTemplates = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/badge-templates', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.templates && data.templates.length > 0) {
          setTemplates(data.templates);
        }
      }
    } catch {
      // ignore
    }
  }, [authToken]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const activeConfig: BadgeCanvasConfig =
    format === 'SQUARE' ? currentTpl.square_config : currentTpl.portrait_config;

  const selectedElement: BadgeLayerElement | undefined = activeConfig.elements.find(
    (el) => el.id === selectedElementId
  );

  const pushHistory = (nextTpl: BadgeTemplate) => {
    const sliced = history.slice(0, historyIdx + 1);
    setHistory([...sliced, nextTpl]);
    setHistoryIdx(sliced.length);
    setCurrentTpl(nextTpl);
  };

  const handleUndo = () => {
    if (historyIdx > 0) {
      setHistoryIdx(historyIdx - 1);
      setCurrentTpl(history[historyIdx - 1]);
    }
  };

  const handleRedo = () => {
    if (historyIdx < history.length - 1) {
      setHistoryIdx(historyIdx + 1);
      setCurrentTpl(history[historyIdx + 1]);
    }
  };

  const updateActiveConfig = (
    updater: (cfg: BadgeCanvasConfig) => BadgeCanvasConfig,
    commitHistory = true
  ) => {
    const nextCfg = updater(activeConfig);
    const nextTpl: BadgeTemplate = {
      ...currentTpl,
      square_config: format === 'SQUARE' ? nextCfg : currentTpl.square_config,
      portrait_config: format === 'PORTRAIT' ? nextCfg : currentTpl.portrait_config,
    };
    if (commitHistory) {
      pushHistory(nextTpl);
    } else {
      setCurrentTpl(nextTpl);
    }
  };

  const updateElement = (
    elementId: string,
    patch: Partial<BadgeLayerElement>,
    commitHistory = true
  ) => {
    updateActiveConfig(
      (cfg) => ({
        ...cfg,
        elements: cfg.elements.map((el) =>
          el.id === elementId ? { ...el, ...patch } : el
        ),
      }),
      commitHistory
    );
  };

  // Render live canvas preview
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderBadgeToCanvas(canvas, activeConfig, SAMPLE_DELEGATE, {
      showDesignation: currentTpl.show_designation,
      showCity: currentTpl.show_city,
      migLogoUrl: currentTpl.mig_logo_url,
      bizconLogoUrl: currentTpl.bizcon_logo_url,
      selectedElementId,
    }).then(() => {
      if (showGuides) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.strokeStyle = 'rgba(0, 174, 239, 0.35)';
          ctx.lineWidth = 2;
          ctx.setLineDash([10, 10]);
          // Center vertical & horizontal alignment guides
          ctx.beginPath();
          ctx.moveTo(activeConfig.width / 2, 0);
          ctx.lineTo(activeConfig.width / 2, activeConfig.height);
          ctx.moveTo(0, activeConfig.height / 2);
          ctx.lineTo(activeConfig.width, activeConfig.height / 2);
          ctx.stroke();
          ctx.restore();
        }
      }
    });
  }, [activeConfig, currentTpl, selectedElementId, showGuides]);

  // Pointer Drag & Hit Detection directly on the Canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = activeConfig.width / rect.width;
    const scaleY = activeConfig.height / rect.height;
    const clickX = (e.clientX - rect.left) * scaleX;
    const clickY = (e.clientY - rect.top) * scaleY;

    // Find topmost unlocked or visible element under pointer
    const sortedTopDown = [...activeConfig.elements]
      .filter((el) => el.visible !== false)
      .sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));

    for (const el of sortedTopDown) {
      if (
        clickX >= el.x &&
        clickX <= el.x + el.width &&
        clickY >= el.y &&
        clickY <= el.y + el.height
      ) {
        setSelectedElementId(el.id);
        if (!el.locked) {
          dragStateRef.current = {
            isDragging: true,
            elementId: el.id,
            startX: clickX,
            startY: clickY,
            origX: el.x,
            origY: el.y,
          };
          canvas.setPointerCapture(e.pointerId);
        }
        return;
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.isDragging || !dragStateRef.current.elementId) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = activeConfig.width / rect.width;
    const scaleY = activeConfig.height / rect.height;
    const curX = (e.clientX - rect.left) * scaleX;
    const curY = (e.clientY - rect.top) * scaleY;

    const dx = Math.round(curX - dragStateRef.current.startX);
    const dy = Math.round(curY - dragStateRef.current.startY);

    updateElement(
      dragStateRef.current.elementId,
      {
        x: dragStateRef.current.origX + dx,
        y: dragStateRef.current.origY + dy,
      },
      false
    );
  };

  const handleCanvasPointerUp = () => {
    if (dragStateRef.current.isDragging) {
      dragStateRef.current.isDragging = false;
      pushHistory(currentTpl);
    }
  };

  const handleLogoFileUpload = (
    target: 'mig_logo_url' | 'bizcon_logo_url' | 'backgroundImageUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      if (target === 'backgroundImageUrl') {
        updateActiveConfig((cfg) => ({ ...cfg, backgroundImageUrl: dataUrl }));
      } else {
        pushHistory({
          ...currentTpl,
          [target]: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveTemplate = async (publishAsActive: boolean) => {
    setSaving(true);
    setSaveMessage('');
    try {
      const res = await fetch('/api/admin/badge-templates', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          ...currentTpl,
          is_active: publishAsActive ? true : currentTpl.is_active,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSaveMessage(
          publishAsActive
            ? `Template "${currentTpl.name}" saved and published as active!`
            : `Template "${currentTpl.name}" saved.`
        );
        await fetchTemplates();
        onTemplateSaved();
      } else {
        setSaveMessage(data.error || 'Error saving template.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="bg-[#160840] border border-[#00AEEF]/30 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400">
              Saved Templates
            </label>
            <select
              value={currentTpl.id}
              onChange={(e) => {
                const found = templates.find((t) => t.id === e.target.value);
                if (found) {
                  setCurrentTpl(found);
                  setHistory([found]);
                  setHistoryIdx(0);
                }
              }}
              className="bg-[#1E0C54] border border-white/20 rounded px-3 py-1.5 text-xs text-white"
            >
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} (v{t.version}) {t.is_active ? '★ Active' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400">
              Template Name
            </label>
            <input
              type="text"
              value={currentTpl.name}
              onChange={(e) =>
                setCurrentTpl({ ...currentTpl, name: e.target.value })
              }
              className="bg-[#1E0C54] border border-white/20 rounded px-3 py-1.5 text-xs text-white"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              const clone: BadgeTemplate = {
                ...currentTpl,
                id: `tpl_${Date.now().toString(36)}`,
                name: `${currentTpl.name} (Copy)`,
                version: 1,
                is_active: false,
              };
              setTemplates([clone, ...templates]);
              setCurrentTpl(clone);
            }}
            className="mt-4 inline-flex items-center gap-1 px-3 py-1.5 bg-[#231060] hover:bg-[#2F167D] text-xs font-bold text-[#00AEEF] rounded border border-[#00AEEF]/30"
          >
            <Plus className="w-3.5 h-3.5" /> New Template Copy
          </button>
        </div>

        {/* Format Switcher & Undo/Redo & Save/Publish */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex bg-[#110530] border border-[#00AEEF]/35 p-1 rounded">
            <button
              type="button"
              onClick={() => {
                setFormat('SQUARE');
                setSelectedElementId(currentTpl.square_config.elements[0]?.id || null);
                setZoom(0.42);
              }}
              className={`px-3 py-1 text-xs font-bold uppercase rounded ${
                format === 'SQUARE'
                  ? 'bg-[#00AEEF] text-[#0B0426]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Square (1080×1080)
            </button>
            <button
              type="button"
              onClick={() => {
                setFormat('PORTRAIT');
                setSelectedElementId(currentTpl.portrait_config.elements[0]?.id || null);
                setZoom(0.28);
              }}
              className={`px-3 py-1 text-xs font-bold uppercase rounded ${
                format === 'PORTRAIT'
                  ? 'bg-[#00AEEF] text-[#0B0426]'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Story (1080×1920)
            </button>
          </div>

          <button
            type="button"
            disabled={historyIdx <= 0}
            onClick={handleUndo}
            title="Undo"
            className="p-2 bg-[#1E0C54] disabled:opacity-40 text-white rounded border border-white/15"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={historyIdx >= history.length - 1}
            onClick={handleRedo}
            title="Redo"
            className="p-2 bg-[#1E0C54] disabled:opacity-40 text-white rounded border border-white/15"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveTemplate(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#231060] hover:bg-[#2E167A] text-white text-xs font-bold uppercase rounded border border-white/20"
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => handleSaveTemplate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#CCFF00] hover:bg-[#b8e600] text-[#0B0426] text-xs font-extrabold uppercase rounded"
          >
            <CheckCircle2 className="w-4 h-4" /> Publish Active Template
          </button>
        </div>
      </div>

      {saveMessage && (
        <div className="bg-[#0B2E38] border border-[#00AEEF] text-white px-4 py-2.5 rounded text-xs">
          {saveMessage}
        </div>
      )}

      {/* Main 3-Column Editor Workspace: Layers (Left) | Interactive Drag Canvas (Center) | Inspector (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN (3 Cols): LAYER MANAGEMENT & LOGO ASSETS */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-[#160840] border border-white/15 rounded-lg p-4 space-y-3">
            <div className="text-xs font-mono uppercase text-[#00AEEF]">
              LAYER ORDER &amp; VISIBILITY
            </div>
            <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
              {[...activeConfig.elements]
                .sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0))
                .map((el) => {
                  const isSel = el.id === selectedElementId;
                  return (
                    <div
                      key={el.id}
                      onClick={() => setSelectedElementId(el.id)}
                      className={`flex items-center justify-between px-2.5 py-2 rounded cursor-pointer border text-xs ${
                        isSel
                          ? 'bg-[#261169] border-[#00AEEF] text-white font-bold'
                          : 'bg-[#120634] border-white/10 text-slate-300 hover:text-white'
                      }`}
                    >
                      <span className="truncate">{el.label}</span>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          title="Bring Forward"
                          onClick={() =>
                            updateElement(el.id, { zIndex: (el.zIndex || 1) + 1 })
                          }
                          className="p-1 hover:text-[#00AEEF]"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Send Backward"
                          onClick={() =>
                            updateElement(el.id, {
                              zIndex: Math.max(1, (el.zIndex || 1) - 1),
                            })
                          }
                          className="p-1 hover:text-[#00AEEF]"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title={el.locked ? 'Unlock Layer' : 'Lock Layer'}
                          onClick={() => updateElement(el.id, { locked: !el.locked })}
                          className="p-1 hover:text-[#CCFF00]"
                        >
                          {el.locked ? (
                            <Lock className="w-3.5 h-3.5 text-[#F59E0B]" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          title={el.visible ? 'Hide Layer' : 'Show Layer'}
                          onClick={() => updateElement(el.id, { visible: !el.visible })}
                          className="p-1 hover:text-[#00AEEF]"
                        >
                          {el.visible !== false ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Optional Fields & Independent Logo Replacement */}
          <div className="bg-[#160840] border border-white/15 rounded-lg p-4 space-y-3 text-xs">
            <div className="text-xs font-mono uppercase text-[#00AEEF]">
              BADGE FIELD &amp; LOGO SETTINGS
            </div>

            <label className="flex items-center justify-between text-slate-200 cursor-pointer">
              <span>Enable Delegate Designation Field</span>
              <input
                type="checkbox"
                checked={currentTpl.show_designation}
                onChange={(e) =>
                  pushHistory({ ...currentTpl, show_designation: e.target.checked })
                }
                className="w-4 h-4 accent-[#00AEEF]"
              />
            </label>

            <label className="flex items-center justify-between text-slate-200 cursor-pointer">
              <span>Enable Delegate City &amp; State Field</span>
              <input
                type="checkbox"
                checked={currentTpl.show_city}
                onChange={(e) =>
                  pushHistory({ ...currentTpl, show_city: e.target.checked })
                }
                className="w-4 h-4 accent-[#00AEEF]"
              />
            </label>

            <div className="pt-2 border-t border-white/10 space-y-2">
              <label className="cursor-pointer flex items-center justify-between bg-[#1D0C50] hover:bg-[#261169] px-3 py-2 rounded border border-white/15">
                <span>Upload Custom MIG Logo</span>
                <Upload className="w-3.5 h-3.5 text-[#00AEEF]" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoFileUpload('mig_logo_url', e)}
                  className="hidden"
                />
              </label>

              <label className="cursor-pointer flex items-center justify-between bg-[#1D0C50] hover:bg-[#261169] px-3 py-2 rounded border border-white/15">
                <span>Upload Custom BIZCON Logo</span>
                <Upload className="w-3.5 h-3.5 text-[#00AEEF]" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoFileUpload('bizcon_logo_url', e)}
                  className="hidden"
                />
              </label>

              <label className="cursor-pointer flex items-center justify-between bg-[#1D0C50] hover:bg-[#261169] px-3 py-2 rounded border border-white/15">
                <span>Upload Background Texture</span>
                <Upload className="w-3.5 h-3.5 text-[#00AEEF]" />
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleLogoFileUpload('backgroundImageUrl', e)}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        {/* CENTER COLUMN (6 Cols): INTERACTIVE DRAG & DROP CANVAS */}
        <div className="lg:col-span-6 bg-[#0B0322] border border-[#00AEEF]/35 rounded-lg p-4 flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-3 text-xs">
            <span className="font-mono text-slate-300">
              Drag any unlocked element directly on the canvas ({activeConfig.width}×
              {activeConfig.height}px)
            </span>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-slate-300 cursor-pointer mr-2">
                <input
                  type="checkbox"
                  checked={showGuides}
                  onChange={(e) => setShowGuides(e.target.checked)}
                  className="accent-[#00AEEF]"
                />
                Guides
              </label>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.2, +(z - 0.06).toFixed(2)))}
                className="p-1 bg-[#1A0A4A] rounded text-white"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-white tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(0.75, +(z + 0.06).toFixed(2)))}
                className="p-1 bg-[#1A0A4A] rounded text-white"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(format === 'SQUARE' ? 0.42 : 0.28)}
                className="p-1 bg-[#1A0A4A] rounded text-xs text-[#00AEEF]"
              >
                Fit
              </button>
            </div>
          </div>

          <div className="overflow-auto max-h-[600px] w-full flex items-center justify-center p-2">
            <canvas
              ref={previewCanvasRef}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              style={{
                width: Math.round(activeConfig.width * zoom),
                height: Math.round(activeConfig.height * zoom),
              }}
              className="border border-white/20 rounded shadow-2xl cursor-move touch-none"
            />
          </div>
        </div>

        {/* RIGHT COLUMN (3 Cols): ELEMENT PROPERTY INSPECTOR */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-[#160840] border border-white/15 rounded-lg p-4 space-y-3 text-xs">
            <div className="text-xs font-mono uppercase text-[#00AEEF]">
              CANVAS BACKGROUND
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Primary Indigo
                </label>
                <input
                  type="color"
                  value={activeConfig.backgroundColor}
                  onChange={(e) =>
                    updateActiveConfig((cfg) => ({
                      ...cfg,
                      backgroundColor: e.target.value,
                    }))
                  }
                  className="w-full h-8 rounded cursor-pointer bg-transparent"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">
                  Gradient End
                </label>
                <input
                  type="color"
                  value={activeConfig.backgroundGradientEnd}
                  onChange={(e) =>
                    updateActiveConfig((cfg) => ({
                      ...cfg,
                      backgroundGradientEnd: e.target.value,
                    }))
                  }
                  className="w-full h-8 rounded cursor-pointer bg-transparent"
                />
              </div>
            </div>
            <label className="flex items-center justify-between text-slate-200 cursor-pointer pt-1">
              <span>01A Horizontal Scanline Texture</span>
              <input
                type="checkbox"
                checked={activeConfig.showScanlines !== false}
                onChange={(e) =>
                  updateActiveConfig((cfg) => ({
                    ...cfg,
                    showScanlines: e.target.checked,
                  }))
                }
                className="w-4 h-4 accent-[#00AEEF]"
              />
            </label>
          </div>

          {selectedElement ? (
            <div className="bg-[#160840] border border-[#00AEEF]/40 rounded-lg p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono uppercase text-[#CCFF00]">
                  INSPECTOR: {selectedElement.label}
                </span>
                {selectedElement.locked && (
                  <span className="text-[10px] text-[#F59E0B] font-bold">LOCKED</span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400">X Position</label>
                  <input
                    type="number"
                    disabled={selectedElement.locked}
                    value={selectedElement.x}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { x: Number(e.target.value) })
                    }
                    className="w-full bg-[#120636] border border-white/15 rounded px-2 py-1 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400">Y Position</label>
                  <input
                    type="number"
                    disabled={selectedElement.locked}
                    value={selectedElement.y}
                    onChange={(e) =>
                      updateElement(selectedElement.id, { y: Number(e.target.value) })
                    }
                    className="w-full bg-[#120636] border border-white/15 rounded px-2 py-1 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400">Width (px)</label>
                  <input
                    type="number"
                    disabled={selectedElement.locked}
                    value={selectedElement.width}
                    onChange={(e) =>
                      updateElement(selectedElement.id, {
                        width: Math.max(20, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-[#120636] border border-white/15 rounded px-2 py-1 text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400">Height (px)</label>
                  <input
                    type="number"
                    disabled={selectedElement.locked}
                    value={selectedElement.height}
                    onChange={(e) =>
                      updateElement(selectedElement.id, {
                        height: Math.max(20, Number(e.target.value)),
                      })
                    }
                    className="w-full bg-[#120636] border border-white/15 rounded px-2 py-1 text-white"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10px] text-slate-400">
                    Rotation ({selectedElement.rotation || 0}°)
                  </label>
                  <input
                    type="range"
                    min={-45}
                    max={45}
                    disabled={selectedElement.locked}
                    value={selectedElement.rotation || 0}
                    onChange={(e) =>
                      updateElement(selectedElement.id, {
                        rotation: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#00AEEF]"
                  />
                </div>
              </div>

              {selectedElement.type === 'text' && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">
                      Text / Dynamic Token
                    </label>
                    <input
                      type="text"
                      disabled={selectedElement.locked}
                      value={selectedElement.textTemplate || ''}
                      onChange={(e) =>
                        updateElement(selectedElement.id, {
                          textTemplate: e.target.value,
                        })
                      }
                      className="w-full bg-[#120636] border border-white/15 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400">
                        Font Family
                      </label>
                      <select
                        disabled={selectedElement.locked}
                        value={selectedElement.fontFamily || 'Plus Jakarta Sans'}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            fontFamily: e.target.value,
                          })
                        }
                        className="w-full bg-[#120636] border border-white/15 rounded px-2 py-1 text-white"
                      >
                        <option value="Barlow Condensed">Barlow Condensed</option>
                        <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                        <option value="JetBrains Mono">JetBrains Mono</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400">
                        Font Size (px)
                      </label>
                      <input
                        type="number"
                        disabled={selectedElement.locked}
                        value={selectedElement.fontSize || 28}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            fontSize: Number(e.target.value),
                          })
                        }
                        className="w-full bg-[#120636] border border-white/15 rounded px-2 py-1 text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {(['left', 'center', 'right'] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        disabled={selectedElement.locked}
                        onClick={() =>
                          updateElement(selectedElement.id, { textAlign: align })
                        }
                        className={`py-1 rounded uppercase font-bold border ${
                          selectedElement.textAlign === align
                            ? 'bg-[#00AEEF] text-[#0B0426] border-[#00AEEF]'
                            : 'bg-[#120636] text-slate-300 border-white/10'
                        }`}
                      >
                        {align}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-400">
                        Text Color
                      </label>
                      <input
                        type="color"
                        disabled={selectedElement.locked}
                        value={selectedElement.color || '#FFFFFF'}
                        onChange={(e) =>
                          updateElement(selectedElement.id, { color: e.target.value })
                        }
                        className="w-full h-7 rounded cursor-pointer bg-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-400">
                        Box Fill Color
                      </label>
                      <input
                        type="color"
                        disabled={selectedElement.locked}
                        value={selectedElement.backgroundColor || '#00AEEF'}
                        onChange={(e) =>
                          updateElement(selectedElement.id, {
                            backgroundColor: e.target.value,
                          })
                        }
                        className="w-full h-7 rounded cursor-pointer bg-transparent"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#160840] border border-white/10 rounded-lg p-4 text-xs text-slate-400">
              Click any layer in the list or on the canvas to adjust its position, font, color, or
              rotation.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
