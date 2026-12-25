import { MODEL_PRESETS, SCENE_PRESETS, buildLocalJewelryPrompt } from './presets.js';

export function resolveModelKey(placement, modelStyle, slotId) {
  if (modelStyle === 'male-pair') {
    return slotId === 'model-lifestyle' ? `male_${placement}_alt` : `male_${placement}`;
  }
  if (modelStyle === 'unisex') {
    return slotId === 'model-lifestyle' ? `male_${placement}` : `female_${placement}`;
  }
  // default: 'female-pair'
  return slotId === 'model-lifestyle' ? `female_${placement}_alt` : `female_${placement}`;
}

/**
 * Returns the ordered 5-slot eBay / Etsy Listing Pack blueprint:
 * - 3 Normal Product Images (group: 'product')
 * - 2 Human Model Worn Photos (group: 'model')
 */
export function DEFAULT_PACK_SLOTS(placement = 'hand', modelStyle = 'female-pair') {
  const detailScene =
    placement === 'neck'
      ? 'bust-stand'
      : placement === 'ear'
        ? 'ear-stand'
        : 'elegant-black';

  return [
    {
      id: 'product-hero',
      slotNumber: '01',
      group: 'product',
      enabled: true,
      labelKey: 'pack.slots.hero',
      sceneId: 'pure-white',
      sourcePhotoIndex: 0,
      offlineOverrides: {
        scaleMul: 1.06,
        rotOffset: 0,
        tiltY: 0,
        skewX: 0,
      },
      exportFileBase: '01-product-white',
    },
    {
      id: 'product-angle',
      slotNumber: '02',
      group: 'product',
      enabled: true,
      labelKey: 'pack.slots.angle',
      sceneId: 'marble',
      sourcePhotoIndex: 1,
      offlineOverrides: {
        scaleMul: 0.96,
        rotOffset: -12,
        tiltY: 0.14,
        skewX: -7,
      },
      exportFileBase: '02-product-angle',
    },
    {
      id: 'product-detail',
      slotNumber: '03',
      group: 'product',
      enabled: true,
      labelKey: 'pack.slots.detail',
      sceneId: detailScene,
      sourcePhotoIndex: 2,
      offlineOverrides: {
        scaleMul: placement === 'neck' || placement === 'ear' ? 1.0 : 1.12,
        rotOffset: placement === 'neck' || placement === 'ear' ? 0 : 8,
        tiltY: 0,
        skewX: 0,
      },
      exportFileBase: '03-product-detail',
    },
    {
      id: 'model-closeup',
      slotNumber: '04',
      group: 'model',
      enabled: true,
      labelKey: 'pack.slots.modelCloseup',
      modelKey: resolveModelKey(placement, modelStyle, 'model-closeup'),
      sourcePhotoIndex: 0,
      offlineOverrides: {
        scaleMul: 1.0,
        rotOffset: 0,
        tiltY: 0,
        skewX: 0,
      },
      exportFileBase: '04-model-closeup',
    },
    {
      id: 'model-lifestyle',
      slotNumber: '05',
      group: 'model',
      enabled: true,
      labelKey: 'pack.slots.modelLifestyle',
      modelKey: resolveModelKey(placement, modelStyle, 'model-lifestyle'),
      sourcePhotoIndex: 0,
      offlineOverrides: {
        scaleMul: 1.0,
        rotOffset: 0,
        tiltY: 0,
        skewX: 0,
      },
      exportFileBase: '05-model-lifestyle',
    },
  ];
}

export function getPresetForSlot(slot, placement, modelStyle) {
  if (slot.group === 'model') {
    const key = slot.modelKey || resolveModelKey(placement, modelStyle, slot.id);
    return MODEL_PRESETS[key] || MODEL_PRESETS[`female_${placement}`] || MODEL_PRESETS.female_hand;
  }
  return SCENE_PRESETS.find((s) => s.id === slot.sceneId) || SCENE_PRESETS[0];
}

export function buildListingSlotPrompt({
  slot,
  placement = 'hand',
  gender = 'female',
  sceneId = 'pure-white',
  formatRatio = '1:1',
  hoopThroughLobe = true,
  pieceLabel = 'fine jewelry piece',
  customNote = '',
}) {
  const slotDirections = {
    'product-hero':
      'Clean centered eBay/Etsy primary listing hero shot, pure crisp white seamless backdrop, even shadowless softbox fill with subtle realistic ground contact shadow, tack-sharp facets and metal polish.',
    'product-angle':
      'Elevated three-quarter (3/4) angled product photograph highlighting side profile, prongs, gallery depth, and band curvature against luxury surface texture with soft directional window shadows.',
    'product-detail':
      'High-contrast luxury boutique detail shot emphasizing gemstone sparkle, pavé craftsmanship, surface finish, and crisp silhouette separation for an eBay/Etsy secondary gallery slide.',
    'model-closeup':
      'Editorial macro close-up worn naturally on bare skin showing accurate true-to-life scale, snug fit, and natural contact shadow.',
    'model-lifestyle':
      'Warm sunlit second-angle lifestyle photograph worn naturally on a human model with relaxed natural pose, clothing cuff context, and soft authentic editorial depth of field.',
  };

  const mergedNote = [slotDirections[slot?.id] || '', String(customNote || '').trim()]
    .filter(Boolean)
    .join(' ');

  return buildLocalJewelryPrompt({
    mode: slot?.group === 'model' ? 'model' : 'scene',
    gender,
    placement,
    sceneId: slot?.sceneId || sceneId,
    formatRatio,
    hoopThroughLobe,
    pieceLabel,
    customNote: mergedNote,
  });
}
