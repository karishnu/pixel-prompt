import { clamp, createElement, ensureStyle } from '../shared/utils';

const POPOVER_STYLE_ID = 'ui-select-popover-style';

export class Popover {
    private popoverElement: HTMLElement;
    private promptInput!: HTMLTextAreaElement;
    private copyButton!: HTMLButtonElement;
    private cancelButton!: HTMLButtonElement;
    private onCopy: (promptText: string) => void;
    private onCancel: () => void;

    constructor(onCopy: (promptText: string) => void, onCancel: () => void) {
        this.onCopy = onCopy;
        this.onCancel = onCancel;
        ensureStyle(
            POPOVER_STYLE_ID,
            `
            .ui-select-popover {
                position: fixed;
                width: 280px;
                background: #ffffff;
                border-radius: 10px;
                padding: 12px;
                box-shadow: 0 10px 30px rgba(15, 23, 42, 0.2);
                font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
                z-index: 2147483647;
                opacity: 0;
                transform: translateY(-6px);
                transition: opacity 0.2s ease, transform 0.2s ease;
            }

            .ui-select-popover.visible {
                opacity: 1;
                transform: translateY(0);
            }

            .ui-select-popover textarea {
                width: 100%;
                min-height: 90px;
                resize: vertical;
                border: 1px solid #e2e8f0;
                border-radius: 6px;
                padding: 8px;
                font-size: 13px;
                outline: none;
                box-sizing: border-box;
            }

            .ui-select-popover-actions {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-top: 10px;
            }

            .ui-select-popover-copy {
                background: #4f46e5;
                color: #fff;
                border: none;
                border-radius: 6px;
                padding: 6px 12px;
                font-size: 13px;
                cursor: pointer;
            }

            .ui-select-popover-cancel {
                border: none;
                background: transparent;
                color: #64748b;
                font-size: 12px;
                cursor: pointer;
            }
        `
        );
        this.popoverElement = this.createPopover();
        document.body.appendChild(this.popoverElement);
    }

    private createPopover(): HTMLElement {
        const popover = createElement('div', 'ui-select-popover');
        popover.dataset.uiSelect = 'popover';
        this.promptInput = createElement('textarea');
        this.promptInput.placeholder = 'Describe what to generate...';
        this.copyButton = createElement('button', 'ui-select-popover-copy', 'Copy');
        this.cancelButton = createElement('button', 'ui-select-popover-cancel', 'Cancel');

        const actions = createElement('div', 'ui-select-popover-actions');
        actions.appendChild(this.cancelButton);
        actions.appendChild(this.copyButton);

        popover.appendChild(this.promptInput);
        popover.appendChild(actions);

        this.copyButton.addEventListener('click', () => this.handleCopy());
        this.cancelButton.addEventListener('click', () => this.onCancel());

        return popover;
    }

    public show(selectionRect: DOMRect): void {
        this.popoverElement.style.display = 'block';
        this.popoverElement.classList.add('visible');

        requestAnimationFrame(() => {
            const popoverRect = this.popoverElement.getBoundingClientRect();
            const left = clamp(selectionRect.right + 8, 12, window.innerWidth - popoverRect.width - 12);
            const top = clamp(selectionRect.top, 12, window.innerHeight - popoverRect.height - 12);
            this.popoverElement.style.left = `${left}px`;
            this.popoverElement.style.top = `${top}px`;
            this.promptInput.focus();
        });
    }

    public hide(): void {
        this.popoverElement.classList.remove('visible');
        this.popoverElement.style.display = 'none';
        this.promptInput.value = '';
    }

    private handleCopy(): void {
        const promptText = this.promptInput.value;
        this.onCopy(promptText);
    }
}