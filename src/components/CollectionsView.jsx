import { useState } from 'react';
import { FolderHeart, Image as ImageIcon, Plus, Trash2, X } from 'lucide-react';

export default function CollectionsView({
  folders,
  creations,
  lang,
  onCreateFolder,
  onDeleteFolder,
  onBulkAssignFolder,
  onOpenGalleryFiltered,
  t,
}) {
  const [newName, setNewName] = useState('');
  const [pickerFolder, setPickerFolder] = useState(null);
  const [pickedIds, setPickedIds] = useState(new Set());

  const handleCreate = async (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    await onCreateFolder({ name: trimmed, nameTh: trimmed });
    setNewName('');
  };

  const openPicker = (folder) => {
    setPickerFolder(folder);
    const initial = new Set(creations.filter((c) => c.folderId === folder.id).map((c) => c.id));
    setPickedIds(initial);
  };

  const togglePick = (id) => {
    const next = new Set(pickedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setPickedIds(next);
  };

  const savePicked = async () => {
    if (!pickerFolder) return;
    await onBulkAssignFolder(pickerFolder.id, Array.from(pickedIds));
    setPickerFolder(null);
  };

  return (
    <div className="page-scroll">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t.collections.title}</h1>
          <p className="page-subtitle">{t.collections.subtitle}</p>
        </div>

        <form onSubmit={handleCreate} className="input-row">
          <input
            className="input"
            style={{ width: '240px' }}
            placeholder={t.collections.newPlaceholder}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            <Plus size={15} />
            <span>{t.collections.add}</span>
          </button>
        </form>
      </div>

      <div className="collections-grid">
        {folders.map((folder) => {
          const items = creations.filter((c) => c.folderId === folder.id);
          const thumbs = items.slice(0, 4);
          const title = lang === 'th' ? folder.nameTh || folder.name : folder.name;

          return (
            <div key={folder.id} className="collection-card">
              <div
                className="collage"
                style={{ cursor: 'pointer' }}
                onClick={() => onOpenGalleryFiltered(folder.id)}
              >
                {[0, 1, 2, 3].map((slot) =>
                  thumbs[slot] ? (
                    <img key={thumbs[slot].id} src={thumbs[slot].thumbUrl || thumbs[slot].imageUrl} alt="" />
                  ) : (
                    <div key={slot} className="collage-empty">
                      {slot === 0 && items.length === 0 ? <FolderHeart size={20} /> : null}
                    </div>
                  )
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '14.5px' }}>{title}</div>
                  <div style={{ fontSize: '12px', color: 'var(--ink-muted)' }}>
                    {items.length} {t.collections.itemsCount}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => openPicker(folder)}
                    title={t.collections.pickImages}
                  >
                    <ImageIcon size={13} />
                    <span>{t.collections.pickImages}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon btn-danger"
                    onClick={() => onDeleteFolder(folder.id)}
                    title={t.collections.delete}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {pickerFolder && (
        <div className="modal-backdrop" onClick={() => setPickerFolder(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>
                {t.collections.pickImages}: {lang === 'th' ? pickerFolder.nameTh || pickerFolder.name : pickerFolder.name}
              </strong>
              <button
                type="button"
                className="btn btn-sm btn-icon"
                onClick={() => setPickerFolder(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="modal-body">
              {creations.length === 0 ? (
                <div className="empty-box">{t.gallery.emptyTitle}</div>
              ) : (
                <div className="gallery-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
                  {creations.map((item) => {
                    const checked = pickedIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`gallery-card ${checked ? 'selected' : ''}`}
                        onClick={() => togglePick(item.id)}
                        style={{ cursor: 'pointer' }}
                      >
                        <div className="gallery-img-wrap">
                          <img src={item.thumbUrl || item.imageUrl} alt={item.title} />
                          <div className="gallery-select-check">{checked ? '✓' : ''}</div>
                        </div>
                        <div className="gallery-meta">
                          <div className="gallery-title">{item.title}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '18px' }}>
                <button type="button" className="btn" onClick={() => setPickerFolder(null)}>
                  {t.collections.cancel}
                </button>
                <button type="button" className="btn btn-primary" onClick={savePicked}>
                  {t.collections.saveSelection} ({pickedIds.size})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
