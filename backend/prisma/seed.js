const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const useFrameAssetColumns = true;

const MOCK_FRAMES = [
  {
    name: 'Tanpa Frame',
    category: 'Basic',
    imageUrl: '',
    previewImageUrl: null,
    masterImageUrl: null,
    cssPlaceholder: 'border-0',
    slots: []
  },
  {
    name: 'Beige Friends',
    category: 'Aesthetic',
    imageUrl: '/frames/Beige and Colorful Playful Friends Photo Booth Bookmark.png',
    previewImageUrl: '/frames/Beige and Colorful Playful Friends Photo Booth Bookmark-preview.webp',
    masterImageUrl: '/frames/Beige and Colorful Playful Friends Photo Booth Bookmark.png',
    cssPlaceholder: 'border-4 border-yellow-500 border-dotted bg-transparent',
    slots: [
      { x: 0.0842, y: 0.0202, width: 0.8252, height: 0.3552 },
      { x: 0.0906, y: 0.3736, width: 0.8252, height: 0.3552 }
    ]
  },
  {
    name: 'Modern Friends',
    category: 'Party',
    imageUrl: '/frames/Green and Red Modern Friends Photo Booth Bookmark.png',
    previewImageUrl: '/frames/Green and Red Modern Friends Photo Booth Bookmark-preview.webp',
    masterImageUrl: '/frames/Green and Red Modern Friends Photo Booth Bookmark.png',
    cssPlaceholder: 'border-4 border-green-500 border-dotted bg-transparent',
    slots: [
      { x: 0.0570, y: 0.0463, width: 0.8700, height: 0.2488 },
      { x: 0.0570, y: 0.2988, width: 0.8700, height: 0.2488 },
      { x: 0.0570, y: 0.5484, width: 0.8700, height: 0.2488 }
    ]
  },
  {
    name: 'Newspaper Collage',
    category: 'Aesthetic',
    imageUrl: '/frames/Black and White Creative Photostrip Newspaper Photo Collage.png',
    previewImageUrl: '/frames/Black and White Creative Photostrip Newspaper Photo Collage-preview.webp',
    masterImageUrl: '/frames/Black and White Creative Photostrip Newspaper Photo Collage.png',
    cssPlaceholder: 'border-4 border-gray-400 bg-transparent',
    slots: [
      { x: 0.0409, y: 0.1559, width: 0.4576, height: 0.2436 },
      { x: 0.4998, y: 0.1559, width: 0.4576, height: 0.2436 },
      { x: 0.0409, y: 0.3884, width: 0.4576, height: 0.2438 },
      { x: 0.4998, y: 0.3884, width: 0.4576, height: 0.2438 },
      { x: 0.0409, y: 0.6210, width: 0.4576, height: 0.2436 },
      { x: 0.4998, y: 0.6210, width: 0.4576, height: 0.2436 }
    ]
  },
  {
    name: 'Blue & Pink Friendship',
    category: 'Cute',
    imageUrl: '/frames/Blue and Pink Playful Friendship Photo Strip Bookmark.png',
    previewImageUrl: '/frames/Blue and Pink Playful Friendship Photo Strip Bookmark-preview.webp',
    masterImageUrl: '/frames/Blue and Pink Playful Friendship Photo Strip Bookmark.png',
    cssPlaceholder: 'border-4 border-pink-300 bg-transparent',
    slots: [
      { x: 0.0959, y: 0.1318, width: 0.8087, height: 0.1980 },
      { x: 0.0959, y: 0.3157, width: 0.8087, height: 0.1980 },
      { x: 0.0959, y: 0.4995, width: 0.8087, height: 0.1980 },
      { x: 0.0959, y: 0.6833, width: 0.8087, height: 0.1980 }
    ]
  },
  {
    name: 'Blue Jeans Modern',
    category: 'Vintage',
    imageUrl: '/frames/Blue Jeans Trendy Modern Vintage Photostrip Bookmark.png',
    previewImageUrl: '/frames/Blue Jeans Trendy Modern Vintage Photostrip Bookmark-preview.webp',
    masterImageUrl: '/frames/Blue Jeans Trendy Modern Vintage Photostrip Bookmark.png',
    cssPlaceholder: 'border-4 border-blue-500 bg-transparent',
    slots: [
      { x: 0.0658, y: 0.0267, width: 0.6831, height: 0.1870 },
      { x: 0.2311, y: 0.2513, width: 0.6755, height: 0.1870 },
      { x: 0.0663, y: 0.4756, width: 0.6853, height: 0.1870 },
      { x: 0.2235, y: 0.7000, width: 0.6831, height: 0.1870 }
    ]
  },
  {
    name: 'Brown Playful',
    category: 'Aesthetic',
    imageUrl: '/frames/Brown Playful Friendship Photostrip Bookmark.png',
    previewImageUrl: '/frames/Brown Playful Friendship Photostrip Bookmark-preview.webp',
    masterImageUrl: '/frames/Brown Playful Friendship Photostrip Bookmark.png',
    cssPlaceholder: 'border-4 border-yellow-700 bg-transparent',
    slots: [
      { x: 0.1061, y: 0.1013, width: 0.7873, height: 0.2241 },
      { x: 0.1061, y: 0.3368, width: 0.7873, height: 0.2241 },
      { x: 0.1061, y: 0.5722, width: 0.7873, height: 0.2241 }
    ]
  },
  {
    name: 'Pink Illustrated Friendship',
    category: 'Cute',
    imageUrl: '/frames/Pink and Blue Illustrated Friendship Photobooth Bookmark.png',
    previewImageUrl: '/frames/Pink and Blue Illustrated Friendship Photobooth Bookmark-preview.webp',
    masterImageUrl: '/frames/Pink and Blue Illustrated Friendship Photobooth Bookmark.png',
    cssPlaceholder: 'border-4 border-pink-400 bg-transparent',
    slots: [
      { x: 0.1338, y: 0.0693, width: 0.7905, height: 0.2965 },
      { x: 0.0613, y: 0.3702, width: 0.8737, height: 0.2161 },
      { x: 0.0655, y: 0.5921, width: 0.8652, height: 0.3086 }
    ]
  },
  {
    name: 'Pink Strike A Pose',
    category: 'Cute',
    imageUrl: '/frames/Pink and Blue Minimalist Strike A Pose Photostrip.png',
    previewImageUrl: '/frames/Pink and Blue Minimalist Strike A Pose Photostrip-preview.webp',
    masterImageUrl: '/frames/Pink and Blue Minimalist Strike A Pose Photostrip.png',
    cssPlaceholder: 'border-4 border-pink-400 bg-transparent',
    slots: [
      { x: 0.0633, y: 0.0629, width: 0.8314, height: 0.2017 },
      { x: 0.1465, y: 0.2592, width: 0.7897, height: 0.2017 },
      { x: 0.0633, y: 0.4557, width: 0.8730, height: 0.2017 },
      { x: 0.0633, y: 0.6520, width: 0.8730, height: 0.1874 }
    ]
  },
  {
    name: 'Pink Captured In Fun',
    category: 'Cute',
    imageUrl: '/frames/Pink and Blue Playful Captured In Fun Photostrip.png',
    previewImageUrl: '/frames/Pink and Blue Playful Captured In Fun Photostrip-preview.webp',
    masterImageUrl: '/frames/Pink and Blue Playful Captured In Fun Photostrip.png',
    cssPlaceholder: 'border-4 border-pink-400 bg-transparent',
    slots: [
      { x: 0.0954, y: 0.0712, width: 0.8087, height: 0.2406 },
      { x: 0.0954, y: 0.3108, width: 0.8087, height: 0.2407 },
      { x: 0.0954, y: 0.5504, width: 0.8087, height: 0.2407 }
    ]
  },
  {
    name: 'Purple Vintage Friends',
    category: 'Vintage',
    imageUrl: '/frames/Purple Vintage Friends Photostrip Photo Collage (1).png',
    previewImageUrl: '/frames/Purple Vintage Friends Photostrip Photo Collage (1)-preview.webp',
    masterImageUrl: '/frames/Purple Vintage Friends Photostrip Photo Collage (1).png',
    cssPlaceholder: 'border-4 border-purple-500 bg-transparent',
    slots: [
      { x: 0.0306, y: 0.1888, width: 0.4322, height: 0.2228 },
      { x: 0.5365, y: 0.1888, width: 0.4324, height: 0.2228 },
      { x: 0.0306, y: 0.3952, width: 0.4322, height: 0.2385 },
      { x: 0.5365, y: 0.3952, width: 0.4324, height: 0.2385 },
      { x: 0.0306, y: 0.6172, width: 0.4322, height: 0.2382 },
      { x: 0.5365, y: 0.6172, width: 0.4324, height: 0.2382 }
    ]
  },
  {
    name: 'Yellow Girl Gang',
    category: 'Party',
    imageUrl: '/frames/Yellow and Pink Playful Girl Gang Photobooth Bookmark.png',
    previewImageUrl: '/frames/Yellow and Pink Playful Girl Gang Photobooth Bookmark-preview.webp',
    masterImageUrl: '/frames/Yellow and Pink Playful Girl Gang Photobooth Bookmark.png',
    cssPlaceholder: 'border-4 border-yellow-400 bg-transparent',
    slots: [
      { x: 0.0911, y: 0.0671, width: 0.8172, height: 0.1984 },
      { x: 0.0911, y: 0.2995, width: 0.8172, height: 0.1984 },
      { x: 0.0906, y: 0.5326, width: 0.8177, height: 0.1984 }
    ]
  },
  {
    name: 'Jejak Kebersamaan',
    category: 'Vintage',
    imageUrl: '/frames/Jejak Kebersamaan.png',
    previewImageUrl: '/frames/Jejak Kebersamaan-preview.webp',
    masterImageUrl: '/frames/Jejak Kebersamaan.png',
    cssPlaceholder: 'border-0 bg-transparent',
    slots: [
      { x: 0.0143, y: 0.3239, width: 0.9728, height: 0.3064 },
      { x: 0.3413, y: 0.6344, width: 0.3159, height: 0.1452 },
      { x: 0.0143, y: 0.7643, width: 0.3350, height: 0.2155 },
      { x: 0.6522, y: 0.7643, width: 0.3335, height: 0.2155 }
    ]
  },
  {
    name: 'OMG Checkerboard',
    category: 'Cute',
    imageUrl: '/frames/OMG Checkerboard.png',
    previewImageUrl: '/frames/OMG Checkerboard-preview.webp',
    masterImageUrl: '/frames/OMG Checkerboard.png',
    cssPlaceholder: 'border-0 bg-transparent',
    slots: [
      { x: 0.0656, y: 0.0827, width: 0.3423, height: 0.2507 },
      { x: 0.5437, y: 0.0739, width: 0.4244, height: 0.2732 },
      { x: 0.0656, y: 0.3659, width: 0.3423, height: 0.2507 },
      { x: 0.5437, y: 0.3620, width: 0.4244, height: 0.2732 },
      { x: 0.0656, y: 0.6510, width: 0.3423, height: 0.2507 },
      { x: 0.5437, y: 0.6510, width: 0.4244, height: 0.2693 }
    ]
  },
  {
    name: 'Cinema Premiere',
    category: 'Vintage',
    imageUrl: '/frames/Cinema Premiere.png',
    previewImageUrl: '/frames/Cinema Premiere-preview.webp',
    masterImageUrl: '/frames/Cinema Premiere.png',
    cssPlaceholder: 'border-0 bg-transparent',
    slots: [
      { x: 0.0808, y: 0.2299, width: 0.3852, height: 0.2102 },
      { x: 0.5354, y: 0.2299, width: 0.3852, height: 0.2102 },
      { x: 0.0808, y: 0.4535, width: 0.3852, height: 0.2102 },
      { x: 0.5354, y: 0.4535, width: 0.3852, height: 0.2102 },
      { x: 0.0808, y: 0.6762, width: 0.3852, height: 0.2102 },
      { x: 0.5354, y: 0.6762, width: 0.3852, height: 0.2102 }
    ]
  },
  {
    name: 'Pointer Newspaper',
    category: 'Creative',
    imageUrl: '/frames/Pointer Newspaper.png',
    previewImageUrl: '/frames/Pointer Newspaper-preview.webp',
    masterImageUrl: '/frames/Pointer Newspaper.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0566, y: 0.3685, width: 0.8887, height: 0.2552 },
      { x: 0.6660, y: 0.6992, width: 0.2793, height: 0.1068 },
      { x: 0.0586, y: 0.7656, width: 0.3340, height: 0.1706 }
    ]
  },
  {
    name: 'Pointer Striped',
    category: 'Creative',
    imageUrl: '/frames/Pointer Striped.png',
    previewImageUrl: '/frames/Pointer Striped-preview.webp',
    masterImageUrl: '/frames/Pointer Striped.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0991, y: 0.1034, width: 0.3692, height: 0.2502 },
      { x: 0.5302, y: 0.1034, width: 0.3707, height: 0.2502 },
      { x: 0.1006, y: 0.3641, width: 0.3707, height: 0.2502 },
      { x: 0.5317, y: 0.3641, width: 0.3707, height: 0.2502 },
      { x: 0.1006, y: 0.6249, width: 0.3707, height: 0.2493 },
      { x: 0.5302, y: 0.6249, width: 0.3707, height: 0.2493 }
    ]
  },
  {
    name: 'Film Strip Green',
    category: 'Classic',
    imageUrl: '/frames/Film Strip Green.png',
    previewImageUrl: '/frames/Film Strip Green-preview.webp',
    masterImageUrl: '/frames/Film Strip Green.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.4248, y: 0.1415, width: 0.1529, height: 0.1799 },
      { x: 0.4248, y: 0.3202, width: 0.1529, height: 0.1799 },
      { x: 0.4260, y: 0.4989, width: 0.1516, height: 0.1789 },
      { x: 0.4260, y: 0.6766, width: 0.1516, height: 0.1760 }
    ]
  },
  {
    name: 'Innovation 4 Force Split',
    category: 'Event',
    imageUrl: '/frames/Innovation 4 Force Split.png',
    previewImageUrl: '/frames/Innovation 4 Force Split-preview.webp',
    masterImageUrl: '/frames/Innovation 4 Force Split.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0851, y: 0.0811, width: 0.8299, height: 0.8398 }
    ]
  },
  {
    name: 'Innovation 4 Force World',
    category: 'Event',
    imageUrl: '/frames/Innovation 4 Force World.png',
    previewImageUrl: '/frames/Innovation 4 Force World-preview.webp',
    masterImageUrl: '/frames/Innovation 4 Force World.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0955, y: 0.0771, width: 0.7969, height: 0.7891 }
    ]
  },
  {
    name: 'Panasea Rumahsakit',
    category: 'Creative',
    imageUrl: '/frames/Panasea Rumahsakit.png',
    previewImageUrl: '/frames/Panasea Rumahsakit-preview.webp',
    masterImageUrl: '/frames/Panasea Rumahsakit.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0425, y: 0.0303, width: 0.4135, height: 0.2734 },
      { x: 0.5455, y: 0.0303, width: 0.4120, height: 0.2734 },
      { x: 0.0425, y: 0.3623, width: 0.4135, height: 0.2754 },
      { x: 0.5455, y: 0.3623, width: 0.4120, height: 0.2754 },
      { x: 0.0425, y: 0.6963, width: 0.4135, height: 0.2744 },
      { x: 0.5455, y: 0.6963, width: 0.4120, height: 0.2744 }
    ]
  },
  {
    name: 'Dongker',
    category: 'Aesthetic',
    imageUrl: '/frames/Dongker.png',
    previewImageUrl: '/frames/Dongker-preview.webp',
    masterImageUrl: '/frames/Dongker.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.1217, y: 0.0889, width: 0.3167, height: 0.2227 },
      { x: 0.5513, y: 0.0889, width: 0.3167, height: 0.2227 },
      { x: 0.1217, y: 0.4092, width: 0.3167, height: 0.2227 },
      { x: 0.5513, y: 0.4092, width: 0.3167, height: 0.2227 },
      { x: 0.1217, y: 0.7285, width: 0.3167, height: 0.2227 },
      { x: 0.5513, y: 0.7285, width: 0.3167, height: 0.2227 }
    ]
  },
  {
    name: 'Chrome Subway',
    category: 'Aesthetic',
    imageUrl: '/frames/Chrome Subway.png',
    previewImageUrl: '/frames/Chrome Subway-preview.webp',
    masterImageUrl: '/frames/Chrome Subway.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0704, y: 0.1445, width: 0.3666, height: 0.1738 },
      { x: 0.5645, y: 0.1396, width: 0.3651, height: 0.1748 },
      { x: 0.0704, y: 0.4150, width: 0.3666, height: 0.1738 },
      { x: 0.5645, y: 0.4111, width: 0.3651, height: 0.1738 },
      { x: 0.0704, y: 0.6855, width: 0.3666, height: 0.1748 },
      { x: 0.5645, y: 0.6816, width: 0.3651, height: 0.1738 }
    ]
  },
  {
    name: 'Kirby Sparkle',
    category: 'Cute',
    imageUrl: '/frames/Kirby Sparkle.png',
    previewImageUrl: '/frames/Kirby Sparkle-preview.webp',
    masterImageUrl: '/frames/Kirby Sparkle.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.1055, y: 0.1198, width: 0.791, height: 0.4375 },
      { x: 0.1113, y: 0.6081, width: 0.3711, height: 0.332 },
      { x: 0.5273, y: 0.6081, width: 0.3691, height: 0.3333 }
    ]
  },
  {
    name: 'Pointer Red Collage',
    category: 'Creative',
    imageUrl: '/frames/Pointer Red Collage.png',
    previewImageUrl: '/frames/Pointer Red Collage-preview.webp',
    masterImageUrl: '/frames/Pointer Red Collage.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0391, y: 0.043, width: 0.3438, height: 0.1654 },
      { x: 0.4004, y: 0.0508, width: 0.2598, height: 0.181 },
      { x: 0.6797, y: 0.0299, width: 0.2578, height: 0.194 },
      { x: 0.0508, y: 0.2904, width: 0.8945, height: 0.3672 },
      { x: 0.0391, y: 0.7552, width: 0.2617, height: 0.1888 },
      { x: 0.3223, y: 0.7943, width: 0.3379, height: 0.1849 },
      { x: 0.6758, y: 0.7552, width: 0.2871, height: 0.2253 }
    ]
  },
  {
    name: 'Pointer Green Nusantara',
    category: 'Creative',
    imageUrl: '/frames/pointer-green-nusantara.png',
    previewImageUrl: '/frames/pointer-green-nusantara-preview.webp',
    masterImageUrl: '/frames/pointer-green-nusantara.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.1094, y: 0.1198, width: 0.2793, height: 0.2487 },
      { x: 0.6113, y: 0.1198, width: 0.2793, height: 0.2643 },
      { x: 0.1094, y: 0.4115, width: 0.2793, height: 0.263 },
      { x: 0.6113, y: 0.4115, width: 0.2793, height: 0.2487 },
      { x: 0.1094, y: 0.7005, width: 0.2793, height: 0.263 },
      { x: 0.6113, y: 0.7005, width: 0.2793, height: 0.263 }
    ]
  },
  {
    name: 'Sore Vintage',
    category: 'Vintage',
    imageUrl: '/frames/sore-no-photomatics-4x.png',
    previewImageUrl: '/frames/sore-no-photomatics-4x-preview.webp',
    masterImageUrl: '/frames/sore-no-photomatics-4x.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0605, y: 0.1706, width: 0.377, height: 0.2669 },
      { x: 0.5645, y: 0.1706, width: 0.375, height: 0.2669 },
      { x: 0.0391, y: 0.5091, width: 0.4063, height: 0.3307 },
      { x: 0.5449, y: 0.5091, width: 0.4063, height: 0.3398 }
    ]
  },
  {
    name: 'Arcade Machine',
    category: 'Party',
    imageUrl: '/frames/arcade-no-qr-4x.png',
    previewImageUrl: '/frames/arcade-no-qr-4x-preview.webp',
    masterImageUrl: '/frames/arcade-no-qr-4x.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0547, y: 0.0938, width: 0.3965, height: 0.2305 },
      { x: 0.5488, y: 0.0938, width: 0.3945, height: 0.2305 },
      { x: 0.0547, y: 0.3372, width: 0.3965, height: 0.2305 },
      { x: 0.5488, y: 0.3372, width: 0.3945, height: 0.2305 },
      { x: 0.0547, y: 0.5807, width: 0.3965, height: 0.2305 },
      { x: 0.5488, y: 0.5807, width: 0.3945, height: 0.2305 }
    ]
  },
  {
    name: 'Snap On Top',
    category: 'Creative',
    imageUrl: '/frames/Snap On Top.png',
    previewImageUrl: '/frames/Snap On Top-preview.webp',
    masterImageUrl: '/frames/Snap On Top.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0508, y: 0.1862, width: 0.4063, height: 0.207 },
      { x: 0.543, y: 0.1901, width: 0.4043, height: 0.2031 },
      { x: 0.0527, y: 0.4557, width: 0.4043, height: 0.2031 },
      { x: 0.543, y: 0.4557, width: 0.4063, height: 0.2031 },
      { x: 0.0527, y: 0.7292, width: 0.4043, height: 0.1979 },
      { x: 0.543, y: 0.7292, width: 0.4063, height: 0.1979 }
    ]
  },
  {
    name: 'Pointer Folder',
    category: 'Creative',
    imageUrl: '/frames/Pointer Folder.png',
    previewImageUrl: '/frames/Pointer Folder-preview.webp',
    masterImageUrl: '/frames/Pointer Folder.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0313, y: 0.2292, width: 0.4375, height: 0.1823 },
      { x: 0.5313, y: 0.2292, width: 0.4375, height: 0.1823 },
      { x: 0.0313, y: 0.4961, width: 0.4375, height: 0.181 },
      { x: 0.5313, y: 0.4961, width: 0.4375, height: 0.181 },
      { x: 0.0313, y: 0.7617, width: 0.4375, height: 0.1823 },
      { x: 0.5313, y: 0.7617, width: 0.4375, height: 0.1823 }
    ]
  },
  {
    name: 'Spiderman',
    category: 'Party',
    imageUrl: '/frames/Spiderman.png',
    previewImageUrl: '/frames/Spiderman-preview.webp',
    masterImageUrl: '/frames/Spiderman.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0684, y: 0.1224, width: 0.3828, height: 0.1745 },
      { x: 0.5547, y: 0.1224, width: 0.3809, height: 0.1745 },
      { x: 0.0684, y: 0.3815, width: 0.3828, height: 0.1732 },
      { x: 0.5547, y: 0.3815, width: 0.3828, height: 0.1732 },
      { x: 0.0684, y: 0.638, width: 0.3828, height: 0.1745 },
      { x: 0.5547, y: 0.638, width: 0.3809, height: 0.1745 }
    ]
  },
  {
    name: 'Pointer Colorful',
    category: 'Cute',
    imageUrl: '/frames/Pointer Colorful.png',
    previewImageUrl: '/frames/Pointer Colorful-preview.webp',
    masterImageUrl: '/frames/Pointer Colorful.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0547, y: 0.1992, width: 0.3867, height: 0.1979 },
      { x: 0.5605, y: 0.2057, width: 0.3789, height: 0.194 },
      { x: 0.0508, y: 0.4648, width: 0.3926, height: 0.2057 },
      { x: 0.5547, y: 0.4635, width: 0.3848, height: 0.1979 },
      { x: 0.0547, y: 0.7448, width: 0.3809, height: 0.1927 },
      { x: 0.5605, y: 0.7422, width: 0.3809, height: 0.1927 }
    ]
  },
  {
    name: 'Retro Teal Checker',
    category: 'Vintage',
    imageUrl: '/frames/Retro Teal Checker.png',
    previewImageUrl: '/frames/Retro Teal Checker-preview.webp',
    masterImageUrl: '/frames/Retro Teal Checker.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0684, y: 0.0313, width: 0.375, height: 0.2148 },
      { x: 0.5566, y: 0.0313, width: 0.375, height: 0.2148 },
      { x: 0.0684, y: 0.2721, width: 0.375, height: 0.2135 },
      { x: 0.5566, y: 0.2721, width: 0.375, height: 0.2135 },
      { x: 0.0684, y: 0.5117, width: 0.375, height: 0.2148 },
      { x: 0.5566, y: 0.5117, width: 0.375, height: 0.2148 },
      { x: 0.0684, y: 0.7513, width: 0.375, height: 0.2148 },
      { x: 0.5566, y: 0.7513, width: 0.375, height: 0.2148 }
    ]
  },
  {
    name: 'Movie Ticket Pointer',
    category: 'Vintage',
    imageUrl: '/frames/Movie Ticket Pointer.png',
    previewImageUrl: '/frames/Movie Ticket Pointer-preview.webp',
    masterImageUrl: '/frames/Movie Ticket Pointer.png',
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0508, y: 0.1745, width: 0.3984, height: 0.168 },
      { x: 0.5508, y: 0.1745, width: 0.3984, height: 0.168 },
      { x: 0.0508, y: 0.3477, width: 0.3984, height: 0.168 },
      { x: 0.5508, y: 0.3477, width: 0.3984, height: 0.168 },
      { x: 0.0508, y: 0.5221, width: 0.3984, height: 0.168 },
      { x: 0.5508, y: 0.5221, width: 0.3984, height: 0.168 },
      { x: 0.0508, y: 0.6953, width: 0.3984, height: 0.168 },
      { x: 0.5508, y: 0.6953, width: 0.3984, height: 0.168 }
    ]
  },
  {
    name: 'Strawberry Shortcake',
    category: 'Cute',
    imageUrl: '/frames/Strawberry Shortcake.png',
    previewImageUrl: '/frames/Strawberry Shortcake-preview.webp',
    masterImageUrl: '/frames/Strawberry Shortcake.png',
    width: 4800,
    height: 7200,
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0583, y: 0.095, width: 0.395, height: 0.1972 },
      { x: 0.5325, y: 0.095, width: 0.395, height: 0.1972 },
      { x: 0.0583, y: 0.3633, width: 0.395, height: 0.1978 },
      { x: 0.5325, y: 0.3633, width: 0.395, height: 0.1972 },
      { x: 0.0583, y: 0.6322, width: 0.3958, height: 0.1978 },
      { x: 0.5325, y: 0.6322, width: 0.395, height: 0.1978 }
    ]
  },
  {
    name: 'Pointer Vintage Postage',
    category: 'Vintage',
    imageUrl: '/frames/Pointer Vintage Postage.png',
    previewImageUrl: '/frames/Pointer Vintage Postage-preview.webp',
    masterImageUrl: '/frames/Pointer Vintage Postage.png',
    width: 4800,
    height: 7200,
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0767, y: 0.0972, width: 0.3425, height: 0.1683 },
      { x: 0.5792, y: 0.0972, width: 0.3425, height: 0.1683 },
      { x: 0.0767, y: 0.3094, width: 0.3425, height: 0.1683 },
      { x: 0.5792, y: 0.3094, width: 0.3425, height: 0.1683 },
      { x: 0.0767, y: 0.5217, width: 0.3425, height: 0.1689 },
      { x: 0.5792, y: 0.5217, width: 0.3425, height: 0.1689 },
      { x: 0.0767, y: 0.7344, width: 0.3425, height: 0.1683 },
      { x: 0.5792, y: 0.7344, width: 0.3425, height: 0.1683 }
    ]
  },
  {
    name: 'Pointer Tomato Gingham',
    category: 'Cute',
    imageUrl: '/frames/Pointer Tomato Gingham.png',
    previewImageUrl: '/frames/Pointer Tomato Gingham-preview.webp',
    masterImageUrl: '/frames/Pointer Tomato Gingham.png',
    width: 4800,
    height: 7200,
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.0475, y: 0.0289, width: 0.4225, height: 0.19 },
      { x: 0.5275, y: 0.0289, width: 0.4225, height: 0.19 },
      { x: 0.0475, y: 0.2356, width: 0.425, height: 0.1944 },
      { x: 0.5283, y: 0.2356, width: 0.4242, height: 0.1944 },
      { x: 0.0508, y: 0.4428, width: 0.4217, height: 0.1878 },
      { x: 0.5317, y: 0.4428, width: 0.4217, height: 0.1878 },
      { x: 0.0683, y: 0.6694, width: 0.3717, height: 0.1706 },
      { x: 0.5583, y: 0.6694, width: 0.3717, height: 0.1706 }
    ]
  },
  {
    name: 'Pointer Retro Paint',
    category: 'Creative',
    imageUrl: '/frames/Pointer Retro Paint.png',
    previewImageUrl: '/frames/Pointer Retro Paint-preview.webp',
    masterImageUrl: '/frames/Pointer Retro Paint.png',
    width: 4800,
    height: 7200,
    cssPlaceholder: 'bg-transparent',
    slots: [
      { x: 0.04, y: 0.2333, width: 0.4442, height: 0.2339 },
      { x: 0.54, y: 0.2333, width: 0.445, height: 0.2339 },
      { x: 0.04, y: 0.6144, width: 0.4442, height: 0.2339 },
      { x: 0.54, y: 0.6144, width: 0.445, height: 0.2339 }
    ]
  }
];

async function main() {
  console.log('Start seeding...');

  for (const frame of MOCK_FRAMES) {
    let targetFrame = await prisma.frame.findFirst({
      where: { name: frame.name }
    });

    if (targetFrame) {
      targetFrame = await prisma.frame.update({
        where: { id: targetFrame.id },
        data: {
          category: frame.category,
          imageUrl: frame.imageUrl,
          previewImageUrl: frame.previewImageUrl,
          masterImageUrl: frame.masterImageUrl,
          ...(frame.width ? { width: frame.width } : {}),
          ...(frame.height ? { height: frame.height } : {}),
          cssPlaceholder: frame.cssPlaceholder,
          isActive: true,
          deletedAt: null,
        }
      });
      console.log(`Updated frame with id: ${targetFrame.id}`);
    } else {
      targetFrame = await prisma.frame.create({
        data: {
          name: frame.name,
          category: frame.category,
          imageUrl: frame.imageUrl,
          previewImageUrl: frame.previewImageUrl,
          masterImageUrl: frame.masterImageUrl,
          ...(frame.width ? { width: frame.width } : {}),
          ...(frame.height ? { height: frame.height } : {}),
          cssPlaceholder: frame.cssPlaceholder,
          isActive: true,
          deletedAt: null,
        }
      });
      console.log(`Created frame with id: ${targetFrame.id}`);
    }

    // Manage slots
    // Delete existing slots first
    await prisma.frameSlot.deleteMany({
      where: { frameId: targetFrame.id }
    });

    // Create new slots
    if (frame.slots && frame.slots.length > 0) {
      for (const slot of frame.slots) {
        await prisma.frameSlot.create({
          data: {
            frameId: targetFrame.id,
            x: slot.x,
            y: slot.y,
            width: slot.width,
            height: slot.height,
            rotation: 0,
            zIndex: 0
          }
        });
      }
      console.log(`Created ${frame.slots.length} slots for frame ${targetFrame.name}`);
    }
  }

  console.log('Seeding finished.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
