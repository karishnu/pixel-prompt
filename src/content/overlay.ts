import { ensureStyle } from '../shared/utils';

const OVERLAY_STYLE_ID = 'ui-select-overlay-style';

export class Overlay {
    private backdrop: HTMLDivElement | null = null;
    private selectionBox: HTMLDivElement | null = null;
    private isSelecting: boolean = false;

    public activate(): void {
        ensureStyle(
            OVERLAY_STYLE_ID,
            `
            .ui-select-backdrop {
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100vh;
                background: rgba(0, 0, 0, 0.4);
                z-index: 2147483645;
                cursor: crosshair;
            }

            .ui-select-selection-box {
                position: fixed;
                border: 2px solid #4f8cff;
                border-radius: 2px;
                pointer-events: none;
                z-index: 2147483646;
                box-sizing: border-box;
                background: transparent;
                box-shadow: 
                    0 0 0 9999px rgba(0, 0, 0, 0.5),
                    inset 0 0 0 1px rgba(255, 255, 255, 0.2);
            }

            .ui-select-selection-box.dragging {
                border-style: solid;
                border-color: #7b61ff;
            }

            .ui-select-selection-box.locked {
                border-color: #7b61ff;
                border-width: 2px;
            }

            .ui-select-instructions {
                position: fixed;
                top: 20px;
                left: 50%;
                transform: translateX(-50%);
                background: rgba(0, 0, 0, 0.8);
                color: white;
                padding: 10px 20px;
                border-radius: 8px;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                font-size: 14px;
                z-index: 2147483647;
                pointer-events: none;
            }
        `
        );

        if (!this.backdrop) {
            this.backdrop = document.createElement('div');
            this.backdrop.className = 'ui-select-backdrop';
            this.backdrop.dataset.uiSelect = 'overlay';
            document.body.appendChild(this.backdrop);

            // Add instructions
            const instructions = document.createElement('div');
            instructions.className = 'ui-select-instructions';
            instructions.textContent = 'Click and drag to select a region • Press Esc to cancel';
            instructions.dataset.uiSelect = 'overlay';
            document.body.appendChild(instructions);
        }

        if (!this.selectionBox) {
            this.selectionBox = document.createElement('div');
            this.selectionBox.className = 'ui-select-selection-box';
            this.selectionBox.dataset.uiSelect = 'overlay';
            this.selectionBox.style.display = 'none';
            document.body.appendChild(this.selectionBox);
        }
    }

    public deactivate(): void {
        // Remove all overlay elements
        document.querySelectorAll('[data-ui-select="overlay"]').forEach(el => el.remove());
        this.backdrop = null;
        this.selectionBox = null;
        this.isSelecting = false;
    }

    public highlight(_element: Element): void {
        // No hover highlight in screenshot mode - just wait for drag
    }

    public lockSelection(rect: DOMRect): void {
        if (!this.selectionBox) return;
        this.selectionBox.classList.remove('dragging');
        this.selectionBox.classList.add('locked');
        this.applyRect(this.selectionBox, rect);
        this.selectionBox.style.display = 'block';
        this.isSelecting = false;

        // Hide backdrop, keep selection visible
        if (this.backdrop) {
            this.backdrop.style.background = 'transparent';
            this.backdrop.style.pointerEvents = 'none';
        }

        // Remove instructions
        document.querySelector('.ui-select-instructions')?.remove();
    }

    public showDrag(rect: DOMRect): void {
        if (!this.selectionBox) return;
        this.selectionBox.classList.add('dragging');
        this.selectionBox.classList.remove('locked');
        this.applyRect(this.selectionBox, rect);
        this.selectionBox.style.display = 'block';
        this.isSelecting = true;
    }

    public clearSelection(): void {
        if (this.selectionBox) {
            this.selectionBox.style.display = 'none';
            this.selectionBox.classList.remove('dragging', 'locked');
        }
    }

    public getBackdrop(): HTMLElement | null {
        return this.backdrop;
    }

    private applyRect(target: HTMLElement, rect: DOMRect): void {
        target.style.left = `${rect.left}px`;
        target.style.top = `${rect.top}px`;
        target.style.width = `${rect.width}px`;
        target.style.height = `${rect.height}px`;
    }
}