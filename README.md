# SelectionBox

A configurable drag-selection component with conflict detection support. Supports synchronous and asynchronous attribute fetching.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue.svg)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## Features

- 🖱️ **Drag Selection**: Hold left mouse button and drag to select elements
- 🔍 **Conflict Detection**: Automatically detect conflicts among selected elements
- ⚡ **Async Support**: Support both synchronous and asynchronous attribute fetching
- 🎨 **Customizable Styles**: Fully customizable CSS classes for selection box and selected items
- 📜 **Auto Scroll**: Auto-scroll when dragging near container edges
- 🔄 **Dynamic Updates**: Update selectable items dynamically
- 🎛️ **Enable/Disable**: Enable or disable selection functionality dynamically

## 安装 / Installation

### 方式一：直接复制文件（推荐）

直接将 `selectionbox.ts` 和 `index.ts` 复制到你的项目中即可使用。

### 方式二：通过 Git 克隆

```bash
git clone git@github.com:Chen-RT/selectionbox.git
# 然后复制 selectionbox.ts 和 index.ts 到你的项目
```

### 方式三：通过 npm（如果已发布）

```bash
npm install @nuclear/selectionbox
```

## 快速开始 / Quick Start

### 在 TypeScript/ES Module 项目中使用

```typescript
// 直接导入源文件（需要 TypeScript 环境）
import { SelectionBox, ItemConfig } from './selectionbox';

// 或者导入编译后的文件
// import { SelectionBox, ItemConfig } from './dist/index.js';

// Get container and elements
const container = document.getElementById('container')!;
const selectableElements = container.querySelectorAll<HTMLElement>('.selectable-item');
const items: ItemConfig[] = Array.from(selectableElements).map(el => ({ element: el }));

// Create selection box instance
const selectionBox = new SelectionBox({
    container: { element: container },
    items: items,
    
    // Get element attribute (can be sync or async)
    getItemAttribute: async (item: ItemConfig) => {
        return item.element.getAttribute('data-type');
    },
    
    // Style configuration
    styles: {
        selectionBoxClass: 'selection-box',
        selectedClass: 'selected',
        conflictClass: 'conflict',
    },
    
    // Drag threshold
    dragThreshold: 5,
    
    // Ignored elements
    ignoreElements: ['button', 'a', 'input', 'select', 'textarea'],
    
    // Selection change callback (only triggered when selection changes)
    onSelectionChange: (selectedItems: ItemConfig[]) => {
        console.log('Selected', selectedItems.length, 'items');
    },
    
    // Conflict detection callback
    onConflict: (conflictInfo, allAttributes) => {
        if (conflictInfo) {
            console.log('Conflict detected!');
        } else {
            console.log('No conflict');
        }
    },
    
    // Selection end callback
    onSelectionEnd: (selectedItems: ItemConfig[]) => {
        console.log('Selection ended, final selection:', selectedItems.length, 'items');
    },
    
    // Auto-scroll configuration (optional)
    autoScrollEdgeSize: 20, // Auto-scroll edge size in pixels
    autoScrollSpeed: 5,      // Auto-scroll speed in pixels per frame
});

// Enable/disable functionality
selectionBox.setEnable(true);

// Update items
selectionBox.updateItems('.new-selectable-item');

// Get selected items
const selected = selectionBox.getSelectedItems();
```

## API

### SelectionBox Class

#### Constructor

```typescript
new SelectionBox(options: SelectionBoxOptions)
```

#### Methods

- `getSelectedItems(): ItemConfig[]` - Get currently selected items
- `getItemAttributeValue(item: ItemConfig): any` - Get attribute value for an item (if already fetched)
- `clearSelection(): void` - Clear all selections
- `setEnable(enabled: boolean): void` - Enable or disable selection functionality
- `isEnabled(): boolean` - Check if selection is enabled
- `updateItems(items: ItemConfig[] | string): void` - Update selectable items

### Type Definitions

```typescript
interface ContainerConfig {
    element: HTMLElement | string;
}

interface ItemConfig {
    element: HTMLElement;
    [key: string]: any;
}

interface StylesConfig {
    selectionBoxClass?: string;
    selectedClass?: string;
    conflictClass?: string;
}

interface SelectionBoxOptions {
    container: ContainerConfig;
    items: ItemConfig[] | string;
    getItemAttribute?: (item: ItemConfig) => any | Promise<any>;
    styles?: StylesConfig;
    dragThreshold?: number;
    ignoreElements?: string[];
    onSelectionChange?: (selectedItems: ItemConfig[]) => void;
    onConflict?: (conflictInfo: ConflictInfo | null, allAttributes: ElementAttributeResult[]) => void;
    onSelectionEnd?: (selectedItems: ItemConfig[]) => void;
    autoScrollEdgeSize?: number;
    autoScrollSpeed?: number;
}
```

For detailed API documentation, see [API.md](./API.md).

## Browser Support

- Chrome/Edge: ✅ Supported
- Firefox: ✅ Supported
- Safari: ✅ Supported
- IE11: ❌ Not supported (requires Promise and async/await support)

## License

MIT

## Changelog

### v2.0.0

- **Breaking Change**: `container` parameter changed to object format `{ element: HTMLElement | string }`
- **Breaking Change**: `items` parameter changed to `ItemConfig[]` array or selector string
- **Breaking Change**: `getItemAttribute` callback parameter changed from `HTMLElement` to `ItemConfig`
- **Breaking Change**: `getElementAttribute()` method renamed to `getItemAttributeValue()`
- **Breaking Change**: `getSelectedElements()` method renamed to `getSelectedItems()`, returns `ItemConfig[]`
- Added complete TypeScript type definitions
- Migrated code from JavaScript to TypeScript
- Added `setEnable()` method for enabling/disabling functionality
- Added `updateItems()` method for dynamically updating content elements
- Added `onSelectionEnd` callback, triggered when selection ends
- Added edge auto-scroll functionality
- Optimized `onSelectionChange` callback to only trigger when selection changes

---

## 中文文档

### 安装

#### 方式一：直接复制文件（推荐）

直接将 `selectionbox.ts` 和 `index.ts` 复制到你的项目中即可使用。

#### 方式二：通过 Git 克隆

```bash
git clone git@github.com:Chen-RT/selectionbox.git
# 然后复制 selectionbox.ts 和 index.ts 到你的项目
```

### 快速开始

#### 在 TypeScript/ES Module 项目中使用

```typescript
import { SelectionBox, ItemConfig } from './selectionbox';

// 获取容器和元素
const container = document.getElementById('container')!;
const selectableElements = container.querySelectorAll<HTMLElement>('.selectable-item');
const items: ItemConfig[] = Array.from(selectableElements).map(el => ({ element: el }));

// 创建框选实例
const selectionBox = new SelectionBox({
    container: { element: container },
    items: items,
    getItemAttribute: async (item: ItemConfig) => {
        return item.element.getAttribute('data-type');
    }
});
```

### 在普通 HTML 项目中使用

1. 首先编译 TypeScript 代码：
```bash
npm install
npm run build
```

2. 在 HTML 中引入编译后的文件：
```html
<script type="module">
    import { SelectionBox } from './dist/index.js';
    
    const container = document.getElementById('container');
    const selectionBox = new SelectionBox({
        container: { element: container },
        items: '.selectable-item',
        getItemAttribute: async (item) => {
            return item.element.getAttribute('data-type');
        }
    });
</script>
```

### 完整示例

查看 [example.html](./example.html) 文件获取完整的使用示例。

详细的中文使用说明请查看 [API.md](./API.md)。
