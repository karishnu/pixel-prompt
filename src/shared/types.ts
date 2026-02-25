export interface SelectionBounds {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

export interface Component {
    id: string;
    name: string;
    sourceFile: string;
    lines: string[];
}

export interface CopyResult {
    files: Component[];
    totalLines: number;
}

export interface ToastOptions {
    message: string;
    duration?: number; // duration in milliseconds
}

export type Message =
    | { type: 'ENTER_SELECT_MODE' }
    | { type: 'EXIT_SELECT_MODE' }
    | { type: 'COPY_COMPLETE'; payload: { fileCount: number; lineCount: number } }
    | { type: 'CANCEL' };