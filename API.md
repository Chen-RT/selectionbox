# SelectionBox API 文档

## 概述

`SelectionBox` 是一个可配置的框选功能类，支持在容器元素上进行鼠标框选操作，并提供了冲突检测功能。支持同步和异步的属性获取方法。

## 基本用法

```typescript
import { SelectionBox, ItemConfig } from '@nuclear-webui/selectionbox';

const container = document.getElementById('container');
const items: ItemConfig[] = Array.from(
    container.querySelectorAll('.selectable-item')
).map(el => ({ element: el }));

const selectionBox = new SelectionBox({
    container: { element: container },
    items: items,
    getItemAttribute: async (item: ItemConfig) => {
        return item.element.getAttribute('data-type');
    }
});
```

## 构造函数参数

### `options` (Object)

配置选项对象，包含以下属性：

#### `container` (ContainerConfig) **必需**

容器配置对象，包含 `element` 属性。

**类型定义：**
```typescript
interface ContainerConfig {
    element: HTMLElement | string;
}
```

**示例：**
```typescript
container: { element: document.getElementById('myContainer') }
// 或
container: { element: '#myContainer' }
```

#### `items` (ItemConfig[] | string) **必需**

内容元素配置数组或CSS选择器字符串。

**类型定义：**
```typescript
interface ItemConfig {
    element: HTMLElement;
}
```

如果传入字符串，会在容器内查找对应的元素并转换为 `ItemConfig[]`。

**示例：**
```typescript
// 方式1：使用选择器字符串（推荐）
items: '.selectable-item'

// 方式2：直接传入ItemConfig数组
const items: ItemConfig[] = Array.from(
    document.querySelectorAll('.item')
).map(el => ({ element: el }));
items: items
```

#### `getItemAttribute` (Function) **必需**

获取元素属性的方法。可以是同步或异步函数。

**参数：**
- `item` (ItemConfig) - 包含 `element` 属性的配置对象

**返回值：**
- 同步：返回属性值
- 异步：返回 `Promise<属性值>`

**示例：**
```typescript
// 同步方法
getItemAttribute: (item: ItemConfig) => {
    return item.element.getAttribute('data-type');
}

// 异步方法
getItemAttribute: async (item: ItemConfig) => {
    const response = await fetch(`/api/item/${item.element.id}`);
    const data = await response.json();
    return data.type;
}
```

#### `styles` (Object) **可选**

样式配置对象。

**属性：**
- `selectionBoxClass` (string) - 框选框的CSS类名，默认：`'selection-box'`
- `selectedClass` (string) - 选中元素的CSS类名，默认：`'selected'`
- `conflictClass` (string) - 冲突元素的CSS类名，默认：`'conflict'`

**示例：**
```javascript
styles: {
    selectionBoxClass: 'my-selection-box',
    selectedClass: 'my-selected',
    conflictClass: 'my-conflict'
}
```

#### `dragThreshold` (number) **可选**

拖动阈值（像素），超过这个距离才认为是拖动操作。默认：`5`

**示例：**
```javascript
dragThreshold: 10
```

#### `ignoreElements` (Array<string>) **可选**

忽略的元素标签名数组。点击这些元素时不会触发框选。默认：`['button', 'a', 'input', 'select', 'textarea']`

**示例：**
```javascript
ignoreElements: ['button', 'a', 'input', 'select', 'textarea', 'span']
```

#### `onSelectionChange` (Function) **可选**

选择变化时的回调函数。

**参数：**
- `selectedItems` (ItemConfig[]) - 当前选中的元素配置数组

**示例：**
```typescript
onSelectionChange: (selectedItems: ItemConfig[]) => {
    console.log('选中了', selectedItems.length, '个元素');
    selectedItems.forEach(item => {
        console.log('元素ID:', item.element.getAttribute('data-id'));
    });
}
```

#### `onConflict` (Function) **可选**

冲突检测时的回调函数。

**参数：**
- `conflictInfo` (ConflictInfo | null) - 冲突信息对象，如果没有冲突则为 `null`
  - `elements` (HTMLElement[]) - 冲突的元素数组
  - `attributes` (Array<{element: HTMLElement, attribute: any}>) - 元素属性数组
- `allAttributes` (ElementAttributeResult[]) - 所有选中元素的属性数组

**类型定义：**
```typescript
interface ConflictInfo {
    elements: HTMLElement[];
    attributes: Array<{
        element: HTMLElement;
        attribute: any;
    }>;
}

interface ElementAttributeResult {
    element: HTMLElement;
    attribute: any;
}
```

**示例：**
```typescript
onConflict: (conflictInfo: ConflictInfo | null, allAttributes: ElementAttributeResult[]) => {
    if (conflictInfo) {
        console.log('检测到冲突！');
        conflictInfo.attributes.forEach(({ element, attribute }) => {
            console.log(`元素 ${element.id} 的属性:`, attribute);
        });
    } else {
        console.log('无冲突');
    }
}
```

## 实例方法

### `getSelectedItems()`

获取当前选中的元素配置。

**返回值：**
- `ItemConfig[]` - 当前选中的元素配置数组

**示例：**
```typescript
const selected = selectionBox.getSelectedItems();
console.log('当前选中了', selected.length, '个元素');
selected.forEach(item => {
    console.log('元素:', item.element);
});
```

### `getItemAttributeValue(item)`

获取指定元素的属性值（如果已获取）。

**参数：**
- `item` (ItemConfig) - 要获取属性的元素配置

**返回值：**
- 属性值，如果元素属性尚未获取则返回 `undefined`

**示例：**
```typescript
const item: ItemConfig = { element: document.querySelector('.selectable-item')! };
const attribute = selectionBox.getItemAttributeValue(item);
console.log('元素属性:', attribute);
```

### `clearSelection()`

清除所有选中状态。

**示例：**
```javascript
selectionBox.clearSelection();
```

## 冲突检测机制

### 工作原理

1. **框选过程中**：
   - 当元素被框选时，立即启动异步属性获取
   - 使用 `requestAnimationFrame` 进行防抖处理
   - 当属性返回时，立即检测冲突并更新状态

2. **框选结束后**：
   - 等待所有异步请求完成
   - 进行最终的冲突检测
   - 确保显示准确的冲突结果

### 冲突判断规则

- 如果选中元素的属性值**完全相同**，则无冲突
- 如果选中元素的属性值**有任何不同**，则标记为冲突
- 属性值通过 `JSON.stringify()` 进行比较

### 异步处理

- 支持异步属性获取方法
- 如果异步结果在框选过程中返回，会立即更新冲突状态
- 如果异步结果在框选结束后才返回，会在 `endSelection()` 中等待所有请求完成

## CSS 样式

### 框选框样式

框选框会自动创建并添加到容器中，使用 `selectionBoxClass` 指定的类名。

**默认样式示例：**
```css
.selection-box {
    position: absolute;
    border: 2px solid #2196f3;
    background-color: rgba(33, 150, 243, 0.1);
    pointer-events: none;
    z-index: 1000;
    display: none;
}

.selection-box.active {
    display: block;
}
```

### 选中元素样式

选中元素会添加 `selectedClass` 指定的类名。

**默认样式示例：**
```css
.selectable-item.selected {
    background-color: #ffeb3b;
    border-color: #ff9800;
    box-shadow: 0 0 10px rgba(255, 152, 0, 0.5);
    transform: scale(1.1);
}
```

### 冲突元素样式

冲突元素会同时添加 `selectedClass` 和 `conflictClass` 指定的类名。

**默认样式示例：**
```css
.selectable-item.conflict {
    background-color: #ffcdd2;
    border-color: #f44336;
    box-shadow: 0 0 10px rgba(244, 67, 54, 0.5);
}
```

## 完整示例

### TypeScript 示例

```typescript
import { SelectionBox, ItemConfig } from '@nuclear-webui/selectionbox';

// 获取容器和元素
const container = document.getElementById('container')!;
const selectableElements = container.querySelectorAll<HTMLElement>('.item');
const items: ItemConfig[] = Array.from(selectableElements).map(el => ({ element: el }));

// 创建框选实例
const selectionBox = new SelectionBox({
    container: { element: container },
    items: items,
    
    getItemAttribute: async (item: ItemConfig) => {
        // 模拟异步获取属性
        await new Promise(resolve => setTimeout(resolve, 100));
        return item.element.getAttribute('data-type');
    },
    
    onSelectionChange: (selectedItems: ItemConfig[]) => {
        console.log('选中了', selectedItems.length, '个元素');
    },
    
    onConflict: (conflictInfo, allAttributes) => {
        if (conflictInfo) {
            console.log('检测到冲突！');
        } else {
            console.log('无冲突');
        }
    }
});
```

### HTML 示例

```html
<!DOCTYPE html>
<html>
<head>
    <style>
        .container {
            width: 800px;
            height: 600px;
            border: 2px solid #ddd;
            position: relative;
            overflow: auto;
        }
        
        .item {
            position: absolute;
            width: 100px;
            height: 80px;
            background-color: #e3f2fd;
            border: 2px solid #2196f3;
        }
        
        .item.selected {
            background-color: #ffeb3b;
            border-color: #ff9800;
        }
        
        .item.conflict {
            background-color: #ffcdd2;
            border-color: #f44336;
        }
        
        .selection-box {
            position: absolute;
            border: 2px solid #2196f3;
            background-color: rgba(33, 150, 243, 0.1);
            pointer-events: none;
            z-index: 1000;
            display: none;
        }
        
        .selection-box.active {
            display: block;
        }
    </style>
</head>
<body>
    <div class="container" id="container">
        <div class="item" data-id="1" data-type="typeA" style="left: 50px; top: 50px;">Item 1</div>
        <div class="item" data-id="2" data-type="typeA" style="left: 200px; top: 80px;">Item 2</div>
        <div class="item" data-id="3" data-type="typeB" style="left: 350px; top: 120px;">Item 3</div>
    </div>

    <!-- 引入编译后的JavaScript文件 -->
    <script src="selection-box.js"></script>
    <script src="your-app.js"></script>
</body>
</html>
```

## 注意事项

1. **容器定位**：容器元素必须具有 `position: relative` 或 `position: absolute` 样式，框选框才能正确定位。

2. **异步属性获取**：如果使用异步方法获取属性，建议设置合理的超时时间，避免长时间等待。

3. **性能优化**：
   - 框选过程中使用防抖处理，避免频繁调用
   - 异步请求结果会被缓存，避免重复请求
   - 元素不再选中时，会忽略其异步请求的结果

4. **事件冲突**：
   - 点击内容元素本身不会触发框选
   - 点击忽略列表中的元素不会触发框选
   - 只有拖动操作才会触发框选

5. **冲突检测**：
   - 冲突检测基于属性值的比较
   - 属性值通过 `JSON.stringify()` 序列化后比较
   - 确保属性值可以正确序列化

## 浏览器兼容性

- Chrome/Edge: 支持
- Firefox: 支持
- Safari: 支持
- IE11: 不支持（需要 Promise 和 async/await 支持）

## 更新日志

### v1.0.0
- 初始版本
- 支持基本的框选功能
- 支持冲突检测
- 支持异步属性获取
- 支持实时冲突检测

