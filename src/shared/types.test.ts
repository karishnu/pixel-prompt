/**
 * Tests for shared type definitions.
 * Since types are compile-time only, we verify the shape and usage of the types.
 */
import { SelectionBounds, Component, CopyResult, ToastOptions, Message } from './types';

describe('shared types', () => {
    describe('SelectionBounds', () => {
        it('has the correct shape', () => {
            const bounds: SelectionBounds = {
                left: 10,
                top: 20,
                right: 100,
                bottom: 80,
            };
            expect(bounds.left).toBe(10);
            expect(bounds.top).toBe(20);
            expect(bounds.right).toBe(100);
            expect(bounds.bottom).toBe(80);
        });
    });

    describe('Component', () => {
        it('has the correct shape', () => {
            const component: Component = {
                id: 'comp-1',
                name: 'Header',
                sourceFile: 'src/Header.tsx',
                lines: ['import React from "react";', 'export const Header = () => <h1>Title</h1>;'],
            };
            expect(component.id).toBe('comp-1');
            expect(component.name).toBe('Header');
            expect(component.sourceFile).toBe('src/Header.tsx');
            expect(component.lines).toHaveLength(2);
        });
    });

    describe('CopyResult', () => {
        it('has the correct shape', () => {
            const result: CopyResult = {
                files: [
                    { id: '1', name: 'App', sourceFile: 'src/App.tsx', lines: ['line1'] },
                ],
                totalLines: 1,
            };
            expect(result.files).toHaveLength(1);
            expect(result.totalLines).toBe(1);
        });

        it('supports empty files array', () => {
            const result: CopyResult = { files: [], totalLines: 0 };
            expect(result.files).toHaveLength(0);
        });
    });

    describe('ToastOptions', () => {
        it('has required message property', () => {
            const options: ToastOptions = { message: 'Copied!' };
            expect(options.message).toBe('Copied!');
            expect(options.duration).toBeUndefined();
        });

        it('supports optional duration', () => {
            const options: ToastOptions = { message: 'Done', duration: 3000 };
            expect(options.duration).toBe(3000);
        });
    });

    describe('Message', () => {
        it('supports ENTER_SELECT_MODE', () => {
            const msg: Message = { type: 'ENTER_SELECT_MODE' };
            expect(msg.type).toBe('ENTER_SELECT_MODE');
        });

        it('supports EXIT_SELECT_MODE', () => {
            const msg: Message = { type: 'EXIT_SELECT_MODE' };
            expect(msg.type).toBe('EXIT_SELECT_MODE');
        });

        it('supports CANCEL', () => {
            const msg: Message = { type: 'CANCEL' };
            expect(msg.type).toBe('CANCEL');
        });

        it('supports COPY_COMPLETE with payload', () => {
            const msg: Message = {
                type: 'COPY_COMPLETE',
                payload: { fileCount: 3, lineCount: 150 },
            };
            expect(msg.type).toBe('COPY_COMPLETE');
            if (msg.type === 'COPY_COMPLETE') {
                expect(msg.payload.fileCount).toBe(3);
                expect(msg.payload.lineCount).toBe(150);
            }
        });
    });
});
