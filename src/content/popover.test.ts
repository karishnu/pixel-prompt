import { Popover } from './popover';

describe('Popover', () => {
    let popover: Popover;
    let onCopy: jest.Mock;
    let onCancel: jest.Mock;

    beforeEach(() => {
        document.body.innerHTML = '';
        document.head.innerHTML = '';
        onCopy = jest.fn();
        onCancel = jest.fn();
        popover = new Popover(onCopy, onCancel);
    });

    afterEach(() => {
        document.body.innerHTML = '';
        document.head.innerHTML = '';
    });

    it('creates a popover element in the DOM', () => {
        const popoverEl = document.querySelector('.ui-select-popover');
        expect(popoverEl).not.toBeNull();
    });

    it('marks the popover with data-ui-select attribute', () => {
        const el = document.querySelector('[data-ui-select="popover"]');
        expect(el).not.toBeNull();
    });

    it('injects the popover style', () => {
        const style = document.getElementById('ui-select-popover-style');
        expect(style).not.toBeNull();
    });

    it('creates a textarea for prompt input', () => {
        const textarea = document.querySelector('.ui-select-popover textarea');
        expect(textarea).not.toBeNull();
        expect((textarea as HTMLTextAreaElement).placeholder).toContain('Describe');
    });

    it('creates copy and cancel buttons', () => {
        const copy = document.querySelector('.ui-select-popover-copy');
        const cancel = document.querySelector('.ui-select-popover-cancel');
        expect(copy).not.toBeNull();
        expect(copy?.textContent).toBe('Copy');
        expect(cancel).not.toBeNull();
        expect(cancel?.textContent).toBe('Cancel');
    });

    describe('show', () => {
        it('makes the popover visible', () => {
            const rect = new DOMRect(50, 50, 200, 100);
            popover.show(rect);
            const popoverEl = document.querySelector('.ui-select-popover') as HTMLElement;
            expect(popoverEl.style.display).toBe('block');
            expect(popoverEl.classList.contains('visible')).toBe(true);
        });
    });

    describe('hide', () => {
        it('hides the popover and clears input', () => {
            popover.show(new DOMRect(50, 50, 200, 100));

            // Type something into the textarea
            const textarea = document.querySelector('.ui-select-popover textarea') as HTMLTextAreaElement;
            textarea.value = 'some prompt';

            popover.hide();
            const popoverEl = document.querySelector('.ui-select-popover') as HTMLElement;
            expect(popoverEl.classList.contains('visible')).toBe(false);
            expect(popoverEl.style.display).toBe('none');
            expect(textarea.value).toBe('');
        });
    });

    describe('button interactions', () => {
        it('calls onCancel when cancel button is clicked', () => {
            const cancelBtn = document.querySelector('.ui-select-popover-cancel') as HTMLElement;
            cancelBtn.click();
            expect(onCancel).toHaveBeenCalledTimes(1);
        });

        it('calls onCopy with prompt text when copy button is clicked', () => {
            const textarea = document.querySelector('.ui-select-popover textarea') as HTMLTextAreaElement;
            textarea.value = 'Make it responsive';
            const copyBtn = document.querySelector('.ui-select-popover-copy') as HTMLElement;
            copyBtn.click();
            expect(onCopy).toHaveBeenCalledWith('Make it responsive');
        });

        it('calls onCopy with empty string when no prompt is typed', () => {
            const copyBtn = document.querySelector('.ui-select-popover-copy') as HTMLElement;
            copyBtn.click();
            expect(onCopy).toHaveBeenCalledWith('');
        });
    });
});
