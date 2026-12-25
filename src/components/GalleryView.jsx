import { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  FolderOpen,
  Heart,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { BeforeAfterCompare } from './DesktopStage.jsx';

export default function GalleryView({
  creations,
  folders,
  lang,
  initialFolderFilter = '',
  onToggleFavorite,
  onUpdateFolder,
  onDeleteItems,
  onExportImage,
  onOpenFolder,
  t,
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'fav' | 'comfy' | 'offline'
  const [folderFilter, setFolderFilter] = useState(initialFolderFilter);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [bulkFolder, setBulkFolder] = useState('');
  const [lightboxItem, setLightboxItem] = useState(null);

  const folderNameMap = useMemo(() => {
    const map = {};
    for (const f of folders) map[f.id] = lang === 'th' ? f.nameTh || f.name : f.name;
    return map;
  }, [folders, lang]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return creations.filter((item) => {
      if (filter === 'fav' && !item.favorite) return false;
      if (filter === 'comfy' && !String(item.engineLabel || '').toLowerCase().includes('comfy')) {
        return false;
      }
      if (filter === 'offline' && String(item.engineLabel || '').toLowerCase().includes('comfy')) {
        return false;
      }
      if (folderFilter && item.folderId !== folderFilter) return false;
      if (q) {
        const hay = `${item.title || ''} ${item.engineLabel || ''} ${folderNameMap[item.folderId] || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [creations, filter, folderFilter, search, folderNameMap]);

  const toggleSelect = (id) => {
    const next = new Set(selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelectedIds(next);
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (!window.confirm(t.gallery.confirmDelete)) return;
    await onDeleteItems(ids);
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  const handleMoveSelected = async () => {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    for (const id of ids) {
      await onUpdateFolder(id, bulkFolder);
    }
    setSelectedIds(new Set());
    setSelectMode(false);
  };

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.gallery.title}</h1>
          <p className="page-subtitle">{t.gallery.subtitle}</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="btn" onClick={onOpenFolder}>
            <FolderOpen size={15} />
            <span>{t.nav.openFolder}</span>
          </button>
          <button
            type="button"
            className={`btn ${selectMode ? 'btn-primary' : ''}`}
            onClick={() => {
              setSelectMode((v) => !v);
              setSelectedIds(new Set());
            }}
          >
            {selectMode ? <CheckSquare size={15} /> : <Square size={15} />}
            <span>{selectMode ? t.gallery.cancelSelect : t.gallery.selectMode}</span>
          </button>
        </div>
      </div>

      <div className="toolbar-row">
        <div className="search-box">
          <Search size={15} />
          <input
            className="input"
            placeholder={t.gallery.searchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="chip-row">
          {[
            ['all', t.gallery.filterAll],
            ['fav', t.gallery.filterFav],
            ['comfy', t.gallery.filterComfy],
            ['offline', t.gallery.filterOffline],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`chip ${filter === id ? 'active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          className="select"
          style={{ width: 'auto', minWidth: '150px' }}
          value={folderFilter}
          onChange={(e) => setFolderFilter(e.target.value)}
        >
          <option value="">{t.gallery.filterAll} ({t.nav.collections})</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>
              {lang === 'th' ? f.nameTh || f.name : f.name}
            </option>
          ))}
        </select>
      </div>

      {selectMode && selectedIds.size > 0 && (
        <div
          className="control-card"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '16px',
            flexWrap: 'wrap',
          }}
        >
          <strong>{selectedIds.size} selected</strong>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 'auto' }}
              value={bulkFolder}
              onChange={(e) => setBulkFolder(e.target.value)}
            >
              <option value="">{t.gallery.folderNone}</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {lang === 'th' ? f.nameTh || f.name : f.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-sm" onClick={handleMoveSelected}>
              {t.gallery.moveSelected}
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={handleDeleteSelected}>
              <Trash2 size={14} />
              <span>{t.gallery.deleteSelected}</span>
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="empty-box">
          <strong>{t.gallery.emptyTitle}</strong>
          <span>{t.gallery.emptyDesc}</span>
        </div>
      ) : (
        <div className="gallery-grid">
          {filtered.map((item) => {
            const isComfy = String(item.engineLabel || '').toLowerCase().includes('comfy');
            const selected = selectedIds.has(item.id);
            return (
              <div key={item.id} className={`gallery-card ${selected ? 'selected' : ''}`}>
                <div
                  className="gallery-img-wrap"
                  onClick={() => (selectMode ? toggleSelect(item.id) : setLightboxItem(item))}
                >
                  <img src={item.thumbUrl || item.imageUrl} alt={item.title} loading="lazy" />
                  <span className={`gallery-badge ${isComfy ? 'comfy' : ''}`}>
                    {isComfy ? 'GPU 3D' : 'Offline Pro'}
                  </span>
                  {selectMode && (
                    <div className="gallery-select-check">{selected ? '✓' : ''}</div>
                  )}
                </div>

                <div className="gallery-meta">
                  <div className="gallery-title" title={item.title}>
                    {item.title}
                  </div>
                  <div className="gallery-sub">
                    <span>{item.formatLabel || item.ratio}</span>
                    <span>{item.width}×{item.height}</span>
                  </div>
                  <div className="gallery-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => onToggleFavorite(item.id, !item.favorite)}
                      title={t.gallery.favorite}
                      style={{ color: item.favorite ? '#d94848' : undefined }}
                    >
                      <Heart size={14} fill={item.favorite ? '#d94848' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => onExportImage(item.imageUrl, 'png', item.title)}
                      title={t.gallery.download}
                    >
                      <Download size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon btn-danger"
                      onClick={() => {
                        if (window.confirm(t.gallery.confirmDelete)) onDeleteItems([item.id]);
                      }}
                      title={t.gallery.delete}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {lightboxItem && (
        <div className="modal-backdrop" onClick={() => setLightboxItem(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <strong>{lightboxItem.title}</strong>
                <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                  {lightboxItem.engineLabel} · {lightboxItem.width}×{lightboxItem.height}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onExportImage(lightboxItem.imageUrl, 'png', lightboxItem.title)}
                >
                  <Download size={14} />
                  <span>{t.studio.savePng}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-icon"
                  onClick={() => setLightboxItem(null)}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div
              className="modal-body"
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}
            >
              <BeforeAfterCompare
                beforeUrl={lightboxItem.beforeUrl || lightboxItem.imageUrl}
                afterUrl={lightboxItem.imageUrl}
                aspectStyle={{
                  width: 'min(100%, 620px)',
                  aspectRatio: `${lightboxItem.width || 1} / ${lightboxItem.height || 1}`,
                  maxHeight: '64vh',
                }}
                t={t}
              />
              {lightboxItem.diskPath && (
                <div className="mono-path" style={{ width: '100%' }}>
                  {lightboxItem.diskPath}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
