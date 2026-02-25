import {
    getBoundingRect,
    createElement,
    removeElement,
    copyToClipboard,
    ensureStyle,
    clamp,
    isElementFullyContained,
    deduplicateBySource,
    truncateCopyBundle,
} from './utils';

describe('getBoundingRect', () => {
    it('returns the bounding client rect of an element', () => {
        const el = document.createElement('div');
        document.body.appendChild(el);
        const rect = getBoundingRect(el);
        expect(rect).toBeDefined();
        expect(typeof rect.left).toBe('number');
        expect(typeof rect.top).toBe('number');
        expect(typeof rect.width).toBe('number');
        expect(typeof rect.height).toBe('number');
        document.body.removeChild(el);
    });
});

describe('createElement', () => {
    it('creates an element with the given tag', () => {
        const el = createElement('div');
        expect(el.tagName).toBe('DIV');
    });

    it('sets className when provided', () => {
        const el = createElement('span', 'my-class');
        expect(el.className).toBe('my-class');
    });

    it('does not set className when omitted', () => {
        const el = createElement('p');
        expect(el.className).toBe('');
    });

    it('sets textContent when provided', () => {
        const el = createElement('button', undefined, 'Click me');
        expect(el.textContent).toBe('Click me');
    });

    it('sets textContent to empty string when explicitly passed', () => {
        const el = createElement('div', undefined, '');
        expect(el.textContent).toBe('');
    });

    it('does not set textContent when omitted', () => {
        const el = createElement('div', 'cls');
        expect(el.textContent).toBe('');
    });

    it('sets both className and textContent', () => {
        const el = createElement('a', 'link-class', 'Home');
        expect(el.className).toBe('link-class');
        expect(el.textContent).toBe('Home');
    });

    it('returns the correct element type', () => {
        const textarea = createElement('textarea');
        expect(textarea).toBeInstanceOf(HTMLTextAreaElement);
        const button = createElement('button');
        expect(button).toBeInstanceOf(HTMLButtonElement);
    });
});

describe('removeElement', () => {
    it('removes an element from its parent', () => {
        const parent = document.createElement('div');
        const child = document.createElement('span');
        parent.appendChild(child);
        document.body.appendChild(parent);
        expect(parent.contains(child)).toBe(true);
        removeElement(child);
        expect(parent.contains(child)).toBe(false);
        document.body.removeChild(parent);
    });

    it('handles null gracefully', () => {
        expect(() => removeElement(null)).not.toThrow();
    });

    it('handles undefined gracefully', () => {
        expect(() => removeElement(undefined)).not.toThrow();
    });

    it('handles element with no parent gracefully', () => {
        const orphan = document.createElement('div');
        expect(() => removeElement(orphan)).not.toThrow();
    });
});

describe('copyToClipboard', () => {
    it('writes text to the clipboard', async () => {
        Object.assign(navigator, {
            clipboard: {
                writeText: jest.fn().mockResolvedValue(undefined),
            },
        });

        await copyToClipboard('hello world');
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith('hello world');
    });

    it('propagates errors from clipboard API', async () => {
        Object.assign(navigator, {
            clipboard: {
                writeText: jest.fn().mockRejectedValue(new Error('denied')),
            },
        });

        await expect(copyToClipboard('fail')).rejects.toThrow('denied');
    });
});

describe('ensureStyle', () => {
    afterEach(() => {
        document.head.innerHTML = '';
    });

    it('creates a style element with the given id and CSS', () => {
        ensureStyle('test-style', 'body { color: red; }');
        const style = document.getElementById('test-style') as HTMLStyleElement;
        expect(style).not.toBeNull();
        expect(style.tagName).toBe('STYLE');
        expect(style.textContent).toBe('body { color: red; }');
    });

    it('does not duplicate the style if called again with same id', () => {
        ensureStyle('dup-style', 'body { color: blue; }');
        ensureStyle('dup-style', 'body { color: green; }');
        const styles = document.querySelectorAll('#dup-style');
        expect(styles.length).toBe(1);
        // Should keep original CSS
        expect(styles[0].textContent).toBe('body { color: blue; }');
    });

    it('allows multiple styles with different ids', () => {
        ensureStyle('style-a', 'a {}');
        ensureStyle('style-b', 'b {}');
        expect(document.getElementById('style-a')).not.toBeNull();
        expect(document.getElementById('style-b')).not.toBeNull();
    });
});

describe('clamp', () => {
    it('keeps values within bounds', () => {
        expect(clamp(5, 0, 10)).toBe(5);
    });

    it('clamps to min when value is below', () => {
        expect(clamp(-2, 0, 10)).toBe(0);
    });

    it('clamps to max when value is above', () => {
        expect(clamp(20, 0, 10)).toBe(10);
    });

    it('returns min when value equals min', () => {
        expect(clamp(0, 0, 10)).toBe(0);
    });

    it('returns max when value equals max', () => {
        expect(clamp(10, 0, 10)).toBe(10);
    });

    it('handles negative ranges', () => {
        expect(clamp(-5, -10, -1)).toBe(-5);
        expect(clamp(-15, -10, -1)).toBe(-10);
        expect(clamp(0, -10, -1)).toBe(-1);
    });

    it('returns the value when min equals max', () => {
        expect(clamp(5, 3, 3)).toBe(3);
    });
});

describe('isElementFullyContained', () => {
    it('returns true when child is fully inside selection', () => {
        const selectionRect = { left: 0, top: 0, right: 100, bottom: 100 } as DOMRect;
        const childRect = { left: 10, top: 10, right: 90, bottom: 90 } as DOMRect;
        expect(isElementFullyContained(childRect, selectionRect)).toBe(true);
    });

    it('returns false when child extends left of selection', () => {
        const selectionRect = { left: 0, top: 0, right: 100, bottom: 100 } as DOMRect;
        const childRect = { left: -10, top: 10, right: 90, bottom: 90 } as DOMRect;
        expect(isElementFullyContained(childRect, selectionRect)).toBe(false);
    });

    it('returns false when child extends above selection', () => {
        const selectionRect = { left: 0, top: 0, right: 100, bottom: 100 } as DOMRect;
        const childRect = { left: 10, top: -10, right: 90, bottom: 90 } as DOMRect;
        expect(isElementFullyContained(childRect, selectionRect)).toBe(false);
    });

    it('returns false when child extends right of selection', () => {
        const selectionRect = { left: 0, top: 0, right: 100, bottom: 100 } as DOMRect;
        const childRect = { left: 10, top: 10, right: 110, bottom: 90 } as DOMRect;
        expect(isElementFullyContained(childRect, selectionRect)).toBe(false);
    });

    it('returns false when child extends below selection', () => {
        const selectionRect = { left: 0, top: 0, right: 100, bottom: 100 } as DOMRect;
        const childRect = { left: 10, top: 10, right: 90, bottom: 110 } as DOMRect;
        expect(isElementFullyContained(childRect, selectionRect)).toBe(false);
    });

    it('returns true when child edges match selection exactly', () => {
        const rect = { left: 0, top: 0, right: 100, bottom: 100 } as DOMRect;
        expect(isElementFullyContained(rect, rect)).toBe(true);
    });

    it('returns false when child is completely outside', () => {
        const selectionRect = { left: 0, top: 0, right: 100, bottom: 100 } as DOMRect;
        const childRect = { left: 200, top: 200, right: 300, bottom: 300 } as DOMRect;
        expect(isElementFullyContained(childRect, selectionRect)).toBe(false);
    });
});

describe('deduplicateBySource', () => {
    it('removes duplicate strings', () => {
        expect(deduplicateBySource(['a', 'b', 'a', 'c', 'b'])).toEqual(['a', 'b', 'c']);
    });

    it('returns empty array for empty input', () => {
        expect(deduplicateBySource([])).toEqual([]);
    });

    it('returns same array when no duplicates', () => {
        expect(deduplicateBySource(['x', 'y', 'z'])).toEqual(['x', 'y', 'z']);
    });

    it('preserves order of first occurrence', () => {
        expect(deduplicateBySource(['c', 'a', 'b', 'a', 'c'])).toEqual(['c', 'a', 'b']);
    });
});

describe('truncateCopyBundle', () => {
    it('respects maxFiles cap', () => {
        const bundle = ['line1', 'line2', 'line3', 'line4'];
        const result = truncateCopyBundle(bundle, 2, 1000);
        expect(result.result.length).toBe(2);
        expect(result.truncated).toBe(true);
    });

    it('respects maxLines cap', () => {
        const bundle = ['a\nb\nc', 'd\ne\nf', 'g\nh\ni']; // each has 3 lines
        const result = truncateCopyBundle(bundle, 10, 6);
        expect(result.result.length).toBe(2);
        expect(result.truncated).toBe(true);
    });

    it('returns all items when within both caps', () => {
        const bundle = ['a', 'b', 'c'];
        const result = truncateCopyBundle(bundle, 10, 100);
        expect(result.result.length).toBe(3);
        expect(result.truncated).toBe(false);
    });

    it('returns empty result for empty bundle', () => {
        const result = truncateCopyBundle([], 10, 100);
        expect(result.result).toEqual([]);
        expect(result.truncated).toBe(false);
    });

    it('stops when adding next item would exceed maxLines', () => {
        const bundle = ['a\nb\nc\nd\ne', 'f']; // 5 lines, then 1 line
        const result = truncateCopyBundle(bundle, 10, 4);
        expect(result.result.length).toBe(0);
        expect(result.truncated).toBe(true);
    });

    it('includes single large item that fits exactly', () => {
        const bundle = ['a\nb\nc']; // 3 lines
        const result = truncateCopyBundle(bundle, 5, 3);
        expect(result.result.length).toBe(1);
        expect(result.truncated).toBe(false);
    });
});
