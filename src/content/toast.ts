import { ensureStyle } from '../shared/utils';

const TOAST_STYLE_ID = 'ui-select-toast-style';

export class ToastManager {
    private toastElement: HTMLElement | null = null;
    private timeoutId: number | null = null;

    constructor() {
        ensureStyle(
            TOAST_STYLE_ID,
            `
            .ui-select-toast {
                position: fixed;
                bottom: 20px;
                right: 20px;
                background-color: #111827;
                color: #fff;
                padding: 10px 14px;
                border-radius: 6px;
                font-size: 13px;
                box-shadow: 0 8px 20px rgba(0, 0, 0, 0.2);
                opacity: 0;
                transform: translateY(6px);
                transition: opacity 0.2s ease, transform 0.2s ease;
                pointer-events: none;
                z-index: 2147483647;
            }

            .ui-select-toast.show {
                opacity: 1;
                transform: translateY(0);
            }
        `
        );
        this.createToastElement();
    }

    private createToastElement() {
        this.toastElement = document.createElement('div');
        this.toastElement.className = 'ui-select-toast';
        this.toastElement.dataset.uiSelect = 'toast';
        document.body.appendChild(this.toastElement);
    }

    public showToast(fileCount: number, lineCount: number) {
        if (this.toastElement) {
            this.toastElement.textContent = `Copied (${fileCount} files, ${lineCount} lines)`;
            this.toastElement.classList.add('show');

            if (this.timeoutId) {
                clearTimeout(this.timeoutId);
            }

            this.timeoutId = window.setTimeout(() => {
                this.dismissToast();
            }, 2000);
        }
    }

    private dismissToast() {
        if (this.toastElement) {
            this.toastElement.classList.remove('show');
        }
    }
}

export const toastManager = new ToastManager();