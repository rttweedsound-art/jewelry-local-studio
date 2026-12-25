import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  HardDrive,
  Play,
  RefreshCw,
  Square,
  Upload,
  XCircle,
} from 'lucide-react';
import { desktopClient } from '../bridge/desktopClient.js';

function inspectCustomWorkflowJson(raw) {
  if (!raw || !raw.trim()) return null;
  try {
    const obj = JSON.parse(raw);
    if (Array.isArray(obj.nodes) && Array.isArray(obj.links)) {
      return {
        valid: false,
        message: 'ComfyUI UI format detected (nodes/links). Re-export via Workflow → Export (API).',
      };
    }
    const entries = Object.entries(obj).filter(
      ([, n]) => n && typeof n === 'object' && typeof n.class_type === 'string' && n.inputs
    );
    if (entries.length === 0) {
      return { valid: false, message: 'No valid API nodes found (expected class_type + inputs).' };
    }
    const loadImages = entries.filter(([, n]) => n.class_type === 'LoadImage').length;
    const saves = entries.filter(([, n]) =>
      ['SaveImage', 'SaveImageAdvanced', 'PreviewImage'].includes(n.class_type)
    ).length;
    return {
      valid: true,
      nodeCount: entries.length,
      loadImages,
      saves,
    };
  } catch (err) {
    return { valid: false, message: err?.message || 'Invalid JSON' };
  }
}

export default function LocalEngineView({
  settings,
  gpuInfo,
  comfyStatus,
  comfyProcess,
  downloadStatus,
  catalog,
  galleryDir,
  lang,
  onSaveSettings,
  onRefreshGpu,
  onTestComfy,
  onScanModels,
  onLaunchComfy,
  onStopComfy,
  onStartDownload,
  onCancelDownload,
  onOpenFolder,
  scannedModels,
  t,
}) {
  const [testing, setTesting] = useState(false);
  const [scanning, setScanning] = useState(false);
  const jsonInputRef = useRef(null);

  const workflowCheck = useMemo(
    () => inspectCustomWorkflowJson(settings.comfyCustomJson),
    [settings.comfyCustomJson]
  );

  const handleTest = async () => {
    setTesting(true);
    try {
      await onTestComfy(settings.comfyUrl);
    } finally {
      setTesting(false);
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      await onScanModels(settings.comfyUrl);
    } finally {
      setScanning(false);
    }
  };

  const handlePickComfyDir = async () => {
    const res = await desktopClient.selectDirectory(t.engine.comfyDirLabel);
    if (res?.ok && res.path) {
      await onSaveSettings({ comfyDir: res.path });
    }
  };

  const handleJsonUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      onSaveSettings({ comfyCustomJson: content, comfyPreset: 'custom' });
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const unetOptions = scannedModels?.unets || [];
  const clipOptions = scannedModels?.clips || [];
  const vaeOptions = scannedModels?.vaes || [];

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.engine.title}</h1>
          <p className="page-subtitle">{t.engine.subtitle}</p>
        </div>
        <button type="button" className="btn" onClick={onRefreshGpu}>
          <RefreshCw size={15} />
          <span>{t.engine.refreshGpu}</span>
        </button>
      </div>

      <div className="engine-grid">
        {/* Hardware Detection Card */}
        <section className="panel-card">
          <div className="panel-head">
            <h2 className="panel-title">
              <Cpu size={18} />
              {t.engine.gpuCardTitle}
            </h2>
            <span className={`status-pill ${gpuInfo?.detected ? 'ok' : 'warn'}`}>
              {gpuInfo?.vendor || 'CPU'}
            </span>
          </div>
          <div className="stat-grid">
            <div className="stat-box" style={{ gridColumn: '1 / -1' }}>
              <div className="stat-label">Compute Device</div>
              <div className="stat-value">{gpuInfo?.name || 'CPU'}</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">{t.engine.vramLabel}</div>
              <div className="stat-value">
                {gpuInfo?.vramTotalGb ? `${gpuInfo.vramTotalGb} GB` : 'Shared / N/A'}
              </div>
            </div>
            <div className="stat-box">
              <div className="stat-label">{t.engine.ramLabel}</div>
              <div className="stat-value">{gpuInfo?.systemRamGb || '?'} GB</div>
            </div>
            <div className="stat-box">
              <div className="stat-label">{t.engine.recommendedLabel}</div>
              <div className="stat-value">{gpuInfo?.recommendedPreset || 'offline'}</div>
            </div>
          </div>
        </section>

        {/* Local Disk Storage Card */}
        <section className="panel-card">
          <div className="panel-head">
            <h2 className="panel-title">
              <HardDrive size={18} />
              {t.engine.storageTitle}
            </h2>
          </div>
          <p className="panel-desc">{t.engine.storageDesc}</p>
          <div className="mono-path">{galleryDir || '~/JewelryLocalStudio/gallery'}</div>
          <div>
            <button type="button" className="btn" onClick={onOpenFolder}>
              <FolderOpen size={15} />
              <span>{t.engine.openFolderBtn}</span>
            </button>
          </div>
        </section>

        {/* ComfyUI Connection & Managed Process */}
        <section className="panel-card full">
          <div className="panel-head">
            <h2 className="panel-title">{t.engine.comfyCardTitle}</h2>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <span className={`status-pill ${comfyStatus?.ok ? 'ok' : 'warn'}`}>
                {comfyStatus?.ok
                  ? `${t.engine.connectedOk}${comfyStatus.gpuName ? ` · ${comfyStatus.gpuName}` : ''}`
                  : t.gpu.comfyOffline}
              </span>
              <span className={`status-pill ${comfyProcess?.running ? 'ok' : 'warn'}`}>
                {comfyProcess?.running ? t.engine.runningBadge : t.engine.stoppedBadge}
              </span>
            </div>
          </div>

          <div className="field-grid-2">
            <div>
              <label className="field-label">{t.engine.comfyUrlLabel}</label>
              <div className="input-row">
                <input
                  className="input"
                  value={settings.comfyUrl || 'http://127.0.0.1:8188'}
                  onChange={(e) => onSaveSettings({ comfyUrl: e.target.value }, true)}
                  onBlur={(e) => onSaveSettings({ comfyUrl: e.target.value })}
                />
                <button type="button" className="btn btn-primary" onClick={handleTest} disabled={testing}>
                  {testing ? t.engine.testing : t.engine.testBtn}
                </button>
                <button type="button" className="btn" onClick={handleScan} disabled={scanning}>
                  {t.engine.scanBtn}
                </button>
              </div>
              {comfyStatus && !comfyStatus.ok && comfyStatus.error && (
                <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--danger)' }}>
                  {comfyStatus.error}
                </div>
              )}
            </div>

            <div>
              <label className="field-label">{t.engine.comfyDirLabel}</label>
              <div className="input-row">
                <input
                  className="input"
                  placeholder="C:\ComfyUI  or  /Users/you/ComfyUI"
                  value={settings.comfyDir || ''}
                  onChange={(e) => onSaveSettings({ comfyDir: e.target.value }, true)}
                  onBlur={(e) => onSaveSettings({ comfyDir: e.target.value })}
                />
                {desktopClient.isElectron && (
                  <button type="button" className="btn" onClick={handlePickComfyDir}>
                    {t.engine.browseBtn}
                  </button>
                )}
                {!comfyProcess?.running ? (
                  <button type="button" className="btn btn-gold" onClick={onLaunchComfy}>
                    <Play size={14} />
                    <span>{t.engine.launchBtn}</span>
                  </button>
                ) : (
                  <button type="button" className="btn btn-danger" onClick={onStopComfy}>
                    <Square size={14} />
                    <span>{t.engine.stopBtn}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="field-label">{t.engine.pythonLabel}</label>
            <input
              className="input"
              placeholder="C:\ComfyUI\venv\Scripts\python.exe (optional)"
              value={settings.comfyPython || ''}
              onChange={(e) => onSaveSettings({ comfyPython: e.target.value }, true)}
              onBlur={(e) => onSaveSettings({ comfyPython: e.target.value })}
            />
          </div>

          {comfyProcess?.logs?.length > 0 && (
            <div>
              <div className="field-label">{t.engine.logsTitle}</div>
              <div className="log-box">{comfyProcess.logs.join('\n')}</div>
            </div>
          )}
        </section>

        {/* Workflow & Local Model File Mapping */}
        <section className="panel-card">
          <div className="panel-head">
            <h2 className="panel-title">{t.engine.workflowTitle}</h2>
          </div>

          <div>
            <select
              className="select"
              value={settings.comfyPreset || 'flux2-klein'}
              onChange={(e) => {
                const preset = (catalog?.presets || []).find((p) => p.id === e.target.value);
                onSaveSettings({
                  comfyPreset: e.target.value,
                  ...(preset && preset.defaultSteps > 0 ? { comfySteps: preset.defaultSteps } : {}),
                  ...(preset && preset.defaultCfg > 0 ? { comfyCfg: preset.defaultCfg } : {}),
                });
              }}
            >
              {(catalog?.presets || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="panel-desc" style={{ marginTop: '6px' }}>
              {(() => {
                const active = (catalog?.presets || []).find((p) => p.id === settings.comfyPreset);
                return active ? (lang === 'th' ? active.descTh : active.descEn) : '';
              })()}
            </p>
          </div>

          <div className="tool-hint">{t.engine.scanHint}</div>

          <div>
            <label className="field-label">{t.engine.unetLabel}</label>
            <input
              list="jls-unet-list"
              className="input"
              placeholder="Auto / default from workflow"
              value={settings.comfyUnet || ''}
              onChange={(e) => onSaveSettings({ comfyUnet: e.target.value }, true)}
              onBlur={(e) => onSaveSettings({ comfyUnet: e.target.value })}
            />
            <datalist id="jls-unet-list">
              {unetOptions.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="field-label">{t.engine.clipLabel}</label>
            <input
              list="jls-clip-list"
              className="input"
              placeholder="Auto / default from workflow"
              value={settings.comfyClip || ''}
              onChange={(e) => onSaveSettings({ comfyClip: e.target.value }, true)}
              onBlur={(e) => onSaveSettings({ comfyClip: e.target.value })}
            />
            <datalist id="jls-clip-list">
              {clipOptions.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="field-label">{t.engine.vaeLabel}</label>
            <input
              list="jls-vae-list"
              className="input"
              placeholder="Auto / default from workflow"
              value={settings.comfyVae || ''}
              onChange={(e) => onSaveSettings({ comfyVae: e.target.value }, true)}
              onBlur={(e) => onSaveSettings({ comfyVae: e.target.value })}
            />
            <datalist id="jls-vae-list">
              {vaeOptions.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </div>
        </section>

        {/* Custom Workflow JSON Import */}
        <section className="panel-card">
          <div className="panel-head">
            <h2 className="panel-title">{t.engine.customJsonTitle}</h2>
          </div>
          <p className="panel-desc">{t.engine.customJsonDesc}</p>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={handleJsonUpload}
            />
            <button type="button" className="btn" onClick={() => jsonInputRef.current?.click()}>
              <Upload size={14} />
              <span>{t.engine.uploadJsonBtn}</span>
            </button>
            {settings.comfyCustomJson && (
              <button
                type="button"
                className="btn"
                onClick={() => onSaveSettings({ comfyCustomJson: '', comfyPreset: 'flux2-klein' })}
              >
                {t.engine.clearJsonBtn}
              </button>
            )}
          </div>
          <textarea
            className="textarea"
            style={{ minHeight: '110px', fontFamily: 'ui-monospace, monospace', fontSize: '11px' }}
            placeholder='{ "10": { "class_type": "LoadImage", ... } }'
            value={settings.comfyCustomJson || ''}
            onChange={(e) => onSaveSettings({ comfyCustomJson: e.target.value }, true)}
            onBlur={(e) => onSaveSettings({ comfyCustomJson: e.target.value })}
          />
          {workflowCheck && (
            <div className={`status-pill ${workflowCheck.valid ? 'ok' : 'err'}`} style={{ borderRadius: '10px' }}>
              {workflowCheck.valid ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
              <span>
                {workflowCheck.valid
                  ? `${t.engine.validWorkflow}: ${workflowCheck.nodeCount} nodes · ${workflowCheck.loadImages} LoadImage · ${workflowCheck.saves} SaveImage`
                  : `${t.engine.invalidWorkflow}: ${workflowCheck.message}`}
              </span>
            </div>
          )}
        </section>

        {/* 1-Click Open-Weight Model Downloader */}
        <section className="panel-card full">
          <div className="panel-head">
            <h2 className="panel-title">
              <Download size={18} />
              {t.engine.downloaderTitle}
            </h2>
          </div>
          <p className="panel-desc">{t.engine.downloaderDesc}</p>
          {!settings.comfyDir && <div className="inline-warn">{t.engine.needDirHint}</div>}
          <div className="field-grid-2">
            {(catalog?.downloadPacks || []).map((pack) => {
              const isThisActive = downloadStatus?.active && downloadStatus.packId === pack.id;
              return (
                <div key={pack.id} className="pack-card">
                  <div style={{ fontWeight: 700, fontSize: '13.5px' }}>{pack.title}</div>
                  <div style={{ fontSize: '12px', color: 'var(--ink-secondary)' }}>{pack.sizeNote}</div>
                  <ul style={{ margin: '2px 0 6px', paddingLeft: '18px', fontSize: '11.5px', color: 'var(--ink-muted)' }}>
                    {pack.files.map((f) => (
                      <li key={f.filename}>
                        models/{f.subdir}/{f.filename}
                      </li>
                    ))}
                  </ul>
                  {isThisActive && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ fontSize: '11.5px' }}>
                        [{downloadStatus.fileIndex}/{downloadStatus.totalFiles}] {downloadStatus.currentFile} ({downloadStatus.percent}%)
                      </div>
                      <div className="progress-bar">
                        <div className="progress-fill" style={{ width: `${downloadStatus.percent}%` }} />
                      </div>
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '8px' }}>
                    {!isThisActive ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!settings.comfyDir || downloadStatus?.active}
                        onClick={() => onStartDownload(pack.id)}
                      >
                        <Download size={14} />
                        <span>{t.engine.downloadBtn}</span>
                      </button>
                    ) : (
                      <button type="button" className="btn btn-danger btn-sm" onClick={onCancelDownload}>
                        {t.engine.cancelBtn}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {downloadStatus?.error && (
            <div style={{ fontSize: '12px', color: 'var(--danger)' }}>{downloadStatus.error}</div>
          )}
        </section>
      </div>
    </div>
  );
}
