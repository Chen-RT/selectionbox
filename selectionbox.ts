/**
 * 容器配置接口
 */
export interface ContainerConfig {
    element: HTMLElement | string;
}

/**
 * 内容元素配置接口
 */
export interface ItemConfig {
    element: HTMLElement;
    [key: string]: any;
}

/**
 * 样式配置接口
 */
export interface StylesConfig {
    selectionBoxClass?: string;
    selectedClass?: string;
    conflictClass?: string;
}

/**
 * 冲突信息接口
 */
export interface ConflictInfo {
    elements: HTMLElement[];
    attributes: Array<{
        element: HTMLElement;
        attribute: any;
    }>;
}

/**
 * 元素属性结果接口
 */
export interface ElementAttributeResult {
    element: HTMLElement;
    attribute: any;
}

/**
 * SelectionBox 配置选项接口
 */
export interface SelectionBoxOptions {
    container: ContainerConfig;
    items: ItemConfig[] | string;
    getItemAttribute?: (item: ItemConfig) => any | Promise<any>;
    styles?: StylesConfig;
    dragThreshold?: number;
    ignoreElements?: string[];
    onSelectionChange?: (selectedItems: ItemConfig[]) => void;
    onConflict?: (conflictInfo: ConflictInfo | null, allAttributes: ElementAttributeResult[]) => void;
    onSelectionEnd?: (selectedItems: ItemConfig[]) => void;
    autoScrollEdgeSize?: number; // 边缘自动滚动区域大小（像素），默认20
    autoScrollSpeed?: number; // 自动滚动速度（像素/帧），默认5
}

/**
 * 可配置的框选功能类
 */
export class SelectionBox {
    // 配置相关
    private container: HTMLElement;
    private items: ItemConfig[];
    private getItemAttribute: (item: ItemConfig) => any | Promise<any>;
    private styles: Required<StylesConfig>;
    private dragThreshold: number;
    private ignoreElements: string[];

    // 回调函数
    private onSelectionChange: (selectedItems: ItemConfig[]) => void;
    private onConflict: (conflictInfo: ConflictInfo | null, allAttributes: ElementAttributeResult[]) => void;
    private onSelectionEnd: (selectedItems: ItemConfig[]) => void;

    // 自动滚动配置
    private autoScrollEdgeSize: number;
    private autoScrollSpeed: number;

    // DOM元素
    //@ts-ignore
    private selectionBox: HTMLElement;
    private scrollContainer: HTMLElement | null = null;

    // 状态标志
    private enabled: boolean = true;
    private isSelecting: boolean = false;
    private hasMoved: boolean = false;

    // 坐标
    private startX: number = 0;
    private startY: number = 0;
    private currentX: number = 0;
    private currentY: number = 0;

    // 选中项管理
    private selectedItems: Set<ItemConfig> = new Set();
    private previousSelectedItems: Set<ItemConfig> = new Set();

    // 属性缓存和异步请求
    private itemAttributes: Map<ItemConfig, any> = new Map();
    private pendingAttributeRequests: Map<ItemConfig, Promise<ElementAttributeResult>> = new Map();

    // 定时器和事件处理器
    private checkConflictRequestId: number | null = null;
    private autoScrollTimer: number | null = null;
    private scrollHandler: (() => void) | null = null;

    constructor(options: SelectionBoxOptions) {
        // 解析容器元素
        if (typeof options.container.element === 'string') {
            const container = document.querySelector<HTMLElement>(options.container.element);
            if (!container) {
                throw new Error('容器元素不存在');
            }
            this.container = container;
        } else {
            this.container = options.container.element;
        }

        // 解析内容元素
        if (typeof options.items === 'string') {
            const elements = this.container.querySelectorAll<HTMLElement>(options.items);
            this.items = Array.from(elements).map(el => ({ element: el }));
        } else {
            this.items = options.items;
        }

        // 属性获取方法
        this.getItemAttribute = options.getItemAttribute || (() => { return true; });

        // 样式配置
        this.styles = {
            selectionBoxClass: options.styles?.selectionBoxClass || 'selection-box',
            selectedClass: options.styles?.selectedClass || 'selected',
            conflictClass: options.styles?.conflictClass || 'conflict',
        };

        // 其他配置
        this.dragThreshold = options.dragThreshold || 5;
        this.ignoreElements = options.ignoreElements || ['button', 'a', 'input', 'select', 'textarea'];
        this.onSelectionChange = options.onSelectionChange || (() => {});
        this.onConflict = options.onConflict || (() => {});
        this.onSelectionEnd = options.onSelectionEnd || (() => {});
        this.autoScrollEdgeSize = options.autoScrollEdgeSize || 20;
        this.autoScrollSpeed = options.autoScrollSpeed || 5;

        // 查找实际的滚动容器
        this.findScrollContainer();

        // 创建框选框元素
        this.createSelectionBox();

        // 初始化事件
        this.init();
    }

    private createSelectionBox(): void {
        // 检查container中是否已存在框选框
        let selectionBox = this.container.querySelector<HTMLElement>(`.${this.styles.selectionBoxClass}`);
        if (!selectionBox) {
            selectionBox = document.createElement('div');
            selectionBox.className = this.styles.selectionBoxClass;
            // 使用absolute定位，相对于container
            selectionBox.style.position = 'absolute';
            selectionBox.style.pointerEvents = 'none';
            selectionBox.style.zIndex = '999999'; // 设置一个很高的z-index确保在最上层
            // 设置默认可见样式
            selectionBox.style.border = '2px solid #2196f3';
            selectionBox.style.backgroundColor = 'rgba(33, 150, 243, 0.1)';
            selectionBox.style.display = 'none'; // 默认隐藏，拖动时显示
            selectionBox.style.boxSizing = 'border-box'; // 确保边框计算正确
            selectionBox.style.left = '0';
            selectionBox.style.top = '0';
            selectionBox.style.width = '0';
            selectionBox.style.height = '0';
            // 确保container有relative定位，这样absolute定位才能相对于container
            const containerPosition = window.getComputedStyle(this.container).position;
            if (containerPosition === 'static') {
                this.container.style.position = 'relative';
            }
            this.container.appendChild(selectionBox);
        }
        this.selectionBox = selectionBox;
    }

    private init(): void {
        // 鼠标按下事件
        this.container.addEventListener('mousedown', e => {
            // 如果功能被禁用，不处理
            if (!this.enabled) return;

            if (e.button !== 0) return;

            // 检查是否点击的是忽略的元素
            if (this.ignoreElements.includes((e.target as HTMLElement).tagName.toLowerCase())) {
                return;
            }

            // 无论点击在哪里（包括item上），都记录起始位置
            // 如果拖动超过阈值，则开始框选
            this.startSelection(e);
        });

        // 鼠标移动事件
        document.addEventListener('mousemove', e => {
            // 如果功能被禁用，不处理
            if (!this.enabled) return;

            if (this.isSelecting) {
                if (!this.hasMoved) {
                    const rect = this.container.getBoundingClientRect();
                    const currentX = e.clientX - rect.left + this.container.scrollLeft;
                    const currentY = e.clientY - rect.top + this.container.scrollTop;
                    const distance = Math.sqrt(
                        Math.pow(currentX - this.startX, 2) + Math.pow(currentY - this.startY, 2)
                    );

                    if (distance > this.dragThreshold) {
                        this.hasMoved = true;
                    }
                }

                if (this.hasMoved) {
                    e.preventDefault();
                }

                this.updateSelection(e);
            }
        });

        // 鼠标抬起事件
        document.addEventListener('mouseup', async e => {
            // 如果功能被禁用，不处理
            if (!this.enabled) return;

            if (this.isSelecting) {
                if (!this.hasMoved) {
                    this.clearSelection();
                    this.isSelecting = false;
                    this.hideSelectionBox();
                    this.stopAutoScroll();
                    this.setUserSelect(true);

                    return;
                }

                e.preventDefault();
                await this.endSelection();
            }
        });

        // 防止框选时选中文本
        this.container.addEventListener('selectstart', e => {
            // 如果功能被禁用，不处理
            if (!this.enabled) return;

            if (this.isSelecting) {
                e.preventDefault();

                return false;
            }
        });

        // 同时监听document的selectstart事件，防止整个文档的文本选择
        document.addEventListener('selectstart', e => {
            // 如果功能被禁用，不处理
            if (!this.enabled) return;

            if (this.isSelecting) {
                e.preventDefault();

                return false;
            }
        });

        // 创建滚动监听器（在startSelection时添加，endSelection时移除）
        // 当container滚动时，框选框会跟着container一起移动（因为使用absolute定位）
        this.scrollHandler = () => {
            // 滚动时坐标会在mousemove事件中自动更新，这里不需要额外操作
        };
    }

    /**
     * 设置/恢复文本选择
     */
    private setUserSelect(enabled: boolean): void {
        const value = enabled ? 'none' : '';
        this.container.style.userSelect = value;
        (this.container.style as any).webkitUserSelect = value;
        (this.container.style as any).mozUserSelect = value;
        (this.container.style as any).msUserSelect = value;
    }

    /**
     * 添加滚动监听器
     */
    private addScrollListeners(): void {
        if (this.scrollHandler) {
            this.container.addEventListener('scroll', this.scrollHandler, { passive: true });
            window.addEventListener('scroll', this.scrollHandler, { passive: true });
        }
    }

    /**
     * 移除滚动监听器
     */
    private removeScrollListeners(): void {
        if (this.scrollHandler) {
            this.container.removeEventListener('scroll', this.scrollHandler);
            window.removeEventListener('scroll', this.scrollHandler);
        }
    }

    /**
     * 隐藏框选框
     */
    private hideSelectionBox(): void {
        this.selectionBox.classList.remove('active');
        this.selectionBox.style.display = 'none';
    }

    /**
     * 清理冲突检测相关的异步请求
     */
    private cleanupConflictDetection(): void {
        this.pendingAttributeRequests.clear();
        if (this.checkConflictRequestId !== null) {
            cancelAnimationFrame(this.checkConflictRequestId);
            this.checkConflictRequestId = null;
        }
    }

    private startSelection(e: MouseEvent): void {
        this.isSelecting = true;
        this.hasMoved = false;

        // 禁用文本选择
        this.setUserSelect(false);

        // 清理之前的异步请求
        this.cleanupConflictDetection();

        // 添加滚动监听器
        this.addScrollListeners();

        // 获取容器相对于页面的位置
        const rect = this.container.getBoundingClientRect();

        // 计算相对于容器的坐标
        this.startX = e.clientX - rect.left + this.container.scrollLeft;
        this.startY = e.clientY - rect.top + this.container.scrollTop;

        this.currentX = this.startX;
        this.currentY = this.startY;
    }

    private updateSelection(e: MouseEvent): void {
        if (!this.isSelecting) return;

        const rect = this.container.getBoundingClientRect();
        this.currentX = e.clientX - rect.left + this.container.scrollLeft;
        this.currentY = e.clientY - rect.top + this.container.scrollTop;

        // 只有真正拖动时才显示框选框和检测元素
        if (this.hasMoved) {
            // 显示框选框（如果还没显示）
            if (!this.selectionBox.classList.contains('active')) {
                this.selectionBox.classList.add('active');
                this.selectionBox.style.display = 'block'; // 确保显示
                // 清除之前的选择
                this.clearSelection();
            }

            // 更新框选框
            this.updateSelectionBox();

            // 检测被框选的元素
            this.checkSelectedItems();

            // 检测是否需要自动滚动
            this.checkAutoScroll(e);
        }
    }

    /**
     * 查找实际的滚动容器
     * 可能是container本身，也可能是它的某个父元素（如果container的overflow不是auto/scroll）
     */
    private findScrollContainer(): void {
        // 先检查container本身是否可滚动
        if (this.container.scrollHeight > this.container.clientHeight || 
            this.container.scrollWidth > this.container.clientWidth) {
            this.scrollContainer = this.container;

            return;
        }

        // 如果container不可滚动，向上查找父元素
        let parent: HTMLElement | null = this.container.parentElement;
        while (parent && parent !== document.body) {
            const style = window.getComputedStyle(parent);
            const overflowY = style.overflowY;
            const overflowX = style.overflowX;
            
            // 检查是否有overflow属性且可滚动
            if ((overflowY === 'auto' || overflowY === 'scroll' || overflowX === 'auto' || overflowX === 'scroll') &&
                (parent.scrollHeight > parent.clientHeight || parent.scrollWidth > parent.clientWidth)) {
                this.scrollContainer = parent;

                return;
            }
            
            parent = parent.parentElement;
        }

        // 如果没找到，默认使用container
        this.scrollContainer = this.container;
    }

    /**
     * 检测是否需要自动滚动
     */
    private checkAutoScroll(e: MouseEvent): void {
        if (!this.scrollContainer) {
            return;
        }

        const rect = this.container.getBoundingClientRect();
        const mouseY = e.clientY;
        const containerTop = rect.top;
        const containerBottom = rect.bottom;

        // 检查滚动容器是否可滚动
        const canScrollVertically = this.scrollContainer.scrollHeight > this.scrollContainer.clientHeight;

        if (!canScrollVertically) {
            // 如果不可滚动，停止自动滚动
            this.stopAutoScroll();

            return;
        }

        // 计算鼠标距离容器边缘的距离
        const distanceFromTop = mouseY - containerTop;
        const distanceFromBottom = containerBottom - mouseY;

        // 判断是否在边缘区域
        const isNearTop = distanceFromTop >= 0 && distanceFromTop <= this.autoScrollEdgeSize;
        const isNearBottom = distanceFromBottom >= 0 && distanceFromBottom <= this.autoScrollEdgeSize;

        if (isNearTop) {
            // 靠近顶部，向上滚动
            const scrollAmount = this.calculateScrollSpeed(distanceFromTop);
            this.startAutoScroll(-scrollAmount);
        } else if (isNearBottom) {
            // 靠近底部，向下滚动
            const scrollAmount = this.calculateScrollSpeed(distanceFromBottom);
            this.startAutoScroll(scrollAmount);
        } else {
            // 不在边缘区域，停止自动滚动
            this.stopAutoScroll();
        }
    }

    /**
     * 计算滚动速度（距离边缘越近，滚动越快）
     */
    private calculateScrollSpeed(distanceFromEdge: number): number {
        // 距离边缘越近，速度越快
        // 速度范围：autoScrollSpeed 到 autoScrollSpeed * 2
        const speedMultiplier = 1 + (1 - distanceFromEdge / this.autoScrollEdgeSize);

        return this.autoScrollSpeed * speedMultiplier;
    }

    /**
     * 启动自动滚动
     */
    private startAutoScroll(scrollAmount: number): void {
        if (!this.scrollContainer) {
            return;
        }

        // 如果已经在滚动且方向相同，不需要重新启动
        if (this.autoScrollTimer !== null) {
            return;
        }

        const scroll = () => {
            if (!this.isSelecting || !this.scrollContainer) {
                this.stopAutoScroll();

                return;
            }

            const oldScrollTop = this.scrollContainer.scrollTop;
            this.scrollContainer.scrollTop += scrollAmount;

            // 如果已经滚动到边界，停止自动滚动
            if (this.scrollContainer.scrollTop === oldScrollTop) {
                this.stopAutoScroll();

                return;
            }

            // 继续滚动
            this.autoScrollTimer = requestAnimationFrame(scroll);
        };

        this.autoScrollTimer = requestAnimationFrame(scroll);
    }

    /**
     * 停止自动滚动
     */
    private stopAutoScroll(): void {
        if (this.autoScrollTimer !== null) {
            cancelAnimationFrame(this.autoScrollTimer);
            this.autoScrollTimer = null;
        }
    }

    private updateSelectionBox(): void {
        // 计算相对于container的坐标（absolute定位相对于container）
        const left = Math.min(this.startX, this.currentX);
        const top = Math.min(this.startY, this.currentY);
        const width = Math.abs(this.currentX - this.startX);
        const height = Math.abs(this.currentY - this.startY);

        this.selectionBox.style.left = `${left}px`;
        this.selectionBox.style.top = `${top}px`;
        this.selectionBox.style.width = `${width}px`;
        this.selectionBox.style.height = `${height}px`;
    }

    private checkSelectedItems(): void {
        const boxRect = {
            left: Math.min(this.startX, this.currentX),
            top: Math.min(this.startY, this.currentY),
            right: Math.max(this.startX, this.currentX),
            bottom: Math.max(this.startY, this.currentY),
        };

        // 记录之前的选中元素（用于清理样式和异步请求）
        const previousSelected = new Set(this.selectedItems);

        // 清除所有选中状态
        const containerRect = this.container.getBoundingClientRect();
        this.items.forEach(item => {
            item.element.classList.remove(this.styles.selectedClass);
            // 如果元素不再被选中，清除冲突状态
            if (!previousSelected.has(item)) {
                item.element.classList.remove(this.styles.conflictClass);
            }
        });

        this.selectedItems.clear();

        // 检测每个元素是否被框选
        this.items.forEach(item => {
            const itemRect = item.element.getBoundingClientRect();
            const itemLeft = itemRect.left - containerRect.left + this.container.scrollLeft;
            const itemTop = itemRect.top - containerRect.top + this.container.scrollTop;

            if (
                this.isRectIntersecting(
                    boxRect.left,
                    boxRect.top,
                    boxRect.right,
                    boxRect.bottom,
                    itemLeft,
                    itemTop,
                    itemLeft + itemRect.width,
                    itemTop + itemRect.height
                )
            ) {
                item.element.classList.add(this.styles.selectedClass);
                this.selectedItems.add(item);
            }
        });

        // 取消不再选中元素的异步请求
        previousSelected.forEach(item => {
            if (!this.selectedItems.has(item)) {
                this.pendingAttributeRequests.delete(item);
                this.itemAttributes.delete(item);
            }
        });

        // 检查选中项是否发生变化（与上一次框选的结果比较，而不是与本次框选过程中的上一次比较）
        const hasChanged = this.hasSelectedItemsChanged(this.previousSelectedItems, this.selectedItems);
        
        // 只有当选中项发生变化时才触发回调
        if (hasChanged) {
            this.previousSelectedItems = new Set(this.selectedItems);
            this.onSelectionChange(Array.from(this.selectedItems));
        }

        // 异步检测冲突（防抖处理，避免频繁调用）
        if (this.checkConflictRequestId !== null) {
            cancelAnimationFrame(this.checkConflictRequestId);
        }

        this.checkConflictRequestId = requestAnimationFrame(() => {
            this.checkConflictIncremental();
        });
    }

    /**
     * 增量检测冲突（框选过程中调用）
     * 只获取还没有属性的元素，然后检测冲突
     */
    private async checkConflictIncremental(): Promise<void> {
        const selectedArray = Array.from(this.selectedItems);
        
        if (selectedArray.length <= 1) {
            selectedArray.forEach(item => {
                item.element.classList.remove(this.styles.conflictClass);
            });

            return;
        }

        // 找出还没有属性的元素
        const itemsNeedingAttribute = selectedArray.filter(
            item => !this.itemAttributes.has(item) && !this.pendingAttributeRequests.has(item)
        );

        // 为需要属性的元素启动异步请求
        itemsNeedingAttribute.forEach(item => {
            const promise = Promise.resolve(this.getItemAttribute(item))
                .then(attribute => {
                    // 检查元素是否还在选中列表中
                    if (!this.selectedItems.has(item)) {
                        this.pendingAttributeRequests.delete(item);

                        return null;
                    }

                    // 请求完成后，存储属性
                    this.itemAttributes.set(item, attribute);
                    this.pendingAttributeRequests.delete(item);

                    // 立即检测冲突（因为可能有新属性返回）
                    this.updateConflictStatus();

                    return { element: item.element, attribute };
                })
                .catch(error => {
                    console.error('获取元素属性失败:', error);
                    this.pendingAttributeRequests.delete(item);

                    return null;
                });

            this.pendingAttributeRequests.set(item, promise as Promise<ElementAttributeResult>);
        });

        // 如果所有元素都有属性了，立即检测冲突
        if (itemsNeedingAttribute.length === 0 && selectedArray.length > 0) {
            const allHaveAttributes = selectedArray.every(item => this.itemAttributes.has(item));

            if (allHaveAttributes) {
                this.updateConflictStatus();
            }
        }
    }

    /**
     * 更新冲突状态（基于已获取的属性）
     */
    private updateConflictStatus(): void {
        const selectedArray = Array.from(this.selectedItems);
        
        if (selectedArray.length <= 1) {
            selectedArray.forEach(item => {
                item.element.classList.remove(this.styles.conflictClass);
            });

            return;
        }

        // 获取所有已选中元素的属性
        const results = selectedArray
            .filter(item => this.itemAttributes.has(item))
            .map(item => ({
                element: item.element,
                attribute: this.itemAttributes.get(item)!,
            }));

        // 如果还有元素属性未获取完成，暂时不更新冲突状态
        if (results.length < selectedArray.length) {
            return;
        }

        // 检查属性是否一致
        const uniqueAttributes = Array.from(new Set(results.map(r => JSON.stringify(r.attribute))));
        const hasConflict = uniqueAttributes.length > 1;

        // 更新冲突状态
        selectedArray.forEach(item => {
            if (hasConflict) {
                item.element.classList.add(this.styles.conflictClass);
            } else {
                item.element.classList.remove(this.styles.conflictClass);
            }
        });

        // 触发冲突回调
        const conflictInfo: ConflictInfo | null = hasConflict
            ? {
                  elements: selectedArray.map(item => item.element),
                  attributes: results,
              }
            : null;

        this.onConflict(conflictInfo, results);
    }

    /**
     * 矩形碰撞检测
     */
    private isRectIntersecting(
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        x3: number,
        y3: number,
        x4: number,
        y4: number
    ): boolean {
        return !(x2 < x3 || x4 < x1 || y2 < y3 || y4 < y1);
    }

    /**
     * 检查选中项是否发生变化
     * @param previous 上一次的选中项集合
     * @param current 当前的选中项集合
     * @returns 如果发生变化返回true，否则返回false
     */
    private hasSelectedItemsChanged(previous: Set<ItemConfig>, current: Set<ItemConfig>): boolean {
        if (previous.size !== current.size) {
            return true;
        }

        // 检查是否有元素不同
        for (const item of current) {
            if (!previous.has(item)) {
                return true;
            }
        }

        return false;
    }

    /**
     * 结束框选
     */
    private async endSelection(): Promise<void> {
        if (!this.isSelecting) return;

        this.isSelecting = false;
        this.hasMoved = false;

        // 恢复文本选择
        this.setUserSelect(true);

        // 隐藏框选框
        this.hideSelectionBox();

        // 停止自动滚动
        this.stopAutoScroll();

        // 移除滚动监听器
        this.removeScrollListeners();

        // 检测冲突
        await this.checkConflict();

        // 触发框选结束回调
        this.onSelectionEnd(Array.from(this.selectedItems));

        // 框选结束时，确保触发一次回调（即使选中项没有变化，也要通知最终的选择结果）
        // 检查选中项是否与上一次框选结束时的选中项不同
        const hasChanged = this.hasSelectedItemsChanged(this.previousSelectedItems, this.selectedItems);
        if (hasChanged) {
            this.previousSelectedItems = new Set(this.selectedItems);
            this.onSelectionChange(Array.from(this.selectedItems));
        }
    }

    /**
     * 最终检测冲突（框选结束时调用）
     * 等待所有异步请求完成后再检测
     */
    private async checkConflict(): Promise<void> {
        if (this.selectedItems.size <= 1) {
            // 清除所有冲突状态
            this.items.forEach(item => {
                item.element.classList.remove(this.styles.conflictClass);
            });
            this.onConflict(null, []);

            return;
        }

        // 等待所有进行中的异步请求完成
        const pendingPromises = Array.from(this.pendingAttributeRequests.values());
        if (pendingPromises.length > 0) {
            await Promise.all(pendingPromises);
        }

        // 确保所有选中元素都有属性（框选结束时，等待所有请求完成后再获取剩余的）
        // 这里也要检查 pendingAttributeRequests，避免重复请求
        const itemsNeedingAttribute = Array.from(this.selectedItems).filter(
            item => !this.itemAttributes.has(item) && !this.pendingAttributeRequests.has(item)
        );

        if (itemsNeedingAttribute.length > 0) {
            const attributePromises = itemsNeedingAttribute.map(async item => {
                // 标记为正在请求
                const promise = Promise.resolve(this.getItemAttribute(item)).then(attr => {
                    this.itemAttributes.set(item, attr);
                    this.pendingAttributeRequests.delete(item);

                    return { element: item.element, attribute: attr };
                });
                
                this.pendingAttributeRequests.set(item, promise);

                return promise;
            });

            await Promise.all(attributePromises);
        }

        // 最终检测冲突
        this.updateConflictStatus();
    }

    /**
     * 清除所有选中状态
     */
    public clearSelection(): void {
        this.items.forEach(item => {
            item.element.classList.remove(this.styles.selectedClass);
            item.element.classList.remove(this.styles.conflictClass);
        });
        this.selectedItems.clear();
        this.itemAttributes.clear();

        // 清理异步请求
        this.pendingAttributeRequests.clear();
        if (this.checkConflictRequestId !== null) {
            cancelAnimationFrame(this.checkConflictRequestId);
            this.checkConflictRequestId = null;
        }

        // 检查是否有变化（之前有选中项，现在清空了）
        if (this.previousSelectedItems.size > 0) {
            this.previousSelectedItems.clear();
            // 触发选择变化回调，通知选中列表已清空
            this.onSelectionChange([]);
        }

        // 清除冲突信息
        this.onConflict(null, []);
    }

    /**
     * 获取当前选中的元素
     */
    public getSelectedItems(): ItemConfig[] {
        return Array.from(this.selectedItems);
    }

    /**
     * 获取元素的属性值（如果已获取）
     */
    public getItemAttributeValue(item: ItemConfig): any {
        return this.itemAttributes.get(item);
    }

    /**
     * 启用或禁用框选功能
     * @param enabled 是否启用，true为启用，false为禁用
     */
    public setEnable(enabled: boolean): void {
        this.enabled = enabled;

        // 如果禁用，清理当前状态
        if (!enabled) {
            if (this.isSelecting) {
                this.isSelecting = false;
                this.hasMoved = false;
                this.stopAutoScroll();
                this.setUserSelect(true);
                this.hideSelectionBox();
                this.removeScrollListeners();
            }

            this.clearSelection();
        }
    }

    /**
     * 获取当前功能是否启用
     */
    public isEnabled(): boolean {
        return this.enabled;
    }

    /**
     * 更新可选择的内容元素
     * @param items 新的内容元素，可以是选择器字符串或ItemConfig数组
     */
    public updateItems(items: ItemConfig[] | string): void {
        // 解析新的内容元素
        if (typeof items === 'string') {
            const elements = this.container.querySelectorAll<HTMLElement>(items);
            this.items = Array.from(elements).map(el => ({ element: el }));
        } else {
            this.items = items;
        }

        // 重新查找滚动容器（items更新后，DOM结构可能变化）
        this.findScrollContainer();

        // 清理旧的选中状态和属性缓存
        // 因为items已经改变，之前选中的元素可能已经不存在了
        const oldSelectedItems = Array.from(this.selectedItems);
        
        // 清除所有元素的选中状态
        oldSelectedItems.forEach(item => {
            item.element.classList.remove(this.styles.selectedClass);
            item.element.classList.remove(this.styles.conflictClass);
        });

        // 清理状态
        this.selectedItems.clear();
        this.itemAttributes.clear();
        this.cleanupConflictDetection();

        // 触发选择变化回调，通知选中列表已清空
        this.onSelectionChange([]);

        // 清除冲突信息
        this.onConflict(null, []);
    }
}
