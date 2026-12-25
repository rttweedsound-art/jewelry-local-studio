import {
  Camera,
  Cpu,
  FolderHeart,
  FolderOpen,
  Gem,
  Globe,
  Images,
  LayoutGrid,
} from 'lucide-react';

export default function Sidebar({
  activeTab,
  onSelectTab,
  galleryCount,
  collectionsCount,
  gpuInfo,
  comfyStatus,
  lang,
  onToggleLang,
  onOpenFolder,
  t,
}) {
  const isComfyReady = Boolean(comfyStatus?.ok);
  const hardwareLabel = gpuInfo?.detected
    ? `${gpuInfo.name}${gpuInfo.vramTotalGb ? ` · ${gpuInfo.vramTotalGb} GB` : ''}`
    : `${gpuInfo?.vendor || 'CPU'} · ${gpuInfo?.systemRamGb || '?'} GB RAM`;

  const navItems = [
    { id: 'studio', label: t.nav.studio, icon: Camera },
    { id: 'listing-pack', label: t.nav.listingPack, icon: LayoutGrid },
    { id: 'gallery', label: t.nav.gallery, icon: Images, count: galleryCount },
    { id: 'collections', label: t.nav.collections, icon: FolderHeart, count: collectionsCount },
    { id: 'engine', label: t.nav.engine, icon: Cpu },
  ];

  return (
    <aside className="sidebar">
      <div className="brand-card">
        <div className="brand-mark">
          <Gem size={20} />
        </div>
        <div>
          <div className="brand-title">{t.appName}</div>
          <div className="brand-sub">{t.appTagline}</div>
        </div>
      </div>

      <nav className="nav-list" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              <Icon size={17} />
              <span>{item.label}</span>
              {typeof item.count === 'number' && <span className="nav-count">{item.count}</span>}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          className={`gpu-pill ${isComfyReady ? 'connected' : ''}`}
          onClick={() => onSelectTab('engine')}
        >
          <div className="gpu-pill-top">
            <span className={`status-dot ${isComfyReady ? 'green' : 'amber'}`} />
            <span>{isComfyReady ? t.gpu.comfyConnected : t.gpu.offlineReady}</span>
          </div>
          <div className="gpu-pill-meta" title={hardwareLabel}>
            {isComfyReady
              ? `${comfyStatus.gpuName || hardwareLabel}${comfyStatus.vramGb ? ` · ${comfyStatus.vramGb} GB` : ''}`
              : hardwareLabel}
          </div>
          <div className="gpu-pill-free">{t.gpu.freeUnlimited}</div>
        </button>

        <div className="sidebar-actions">
          <button type="button" className="btn btn-sm" onClick={onOpenFolder}>
            <FolderOpen size={14} />
            <span>{t.nav.openFolder}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={onToggleLang}
            title="Switch language"
          >
            <Globe size={14} />
            <span>{lang === 'th' ? 'EN' : 'ไทย'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
