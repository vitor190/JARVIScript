import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { atalhoDoTeclado, atalhoLegivel, erroAtalho } from '../../shared/atalho.js';

const tecla = (code: string, mods: { ctrl?: boolean; alt?: boolean; shift?: boolean; meta?: boolean } = {}) => ({
  key: '',
  code,
  ctrlKey: !!mods.ctrl,
  altKey: !!mods.alt,
  shiftKey: !!mods.shift,
  metaKey: !!mods.meta,
});

describe('atalho global', () => {
  it('aceita combinações com Ctrl, Alt ou Windows, e F1 a F24 sozinhas', () => {
    for (const ok of ['Ctrl+Shift+J', 'ctrl+shift+j', 'Alt+Space', 'Super+F5', 'CommandOrControl+Alt+0', 'F9', 'Ctrl+Up', 'Ctrl+num5', 'Ctrl+/']) {
      assert.equal(erroAtalho(ok), null, ok);
    }
  });

  it('recusa sem modificador forte, sem tecla, com duas teclas ou com nome estranho', () => {
    for (const ruim of ['J', 'Shift+J', 'Ctrl', 'Ctrl+Shift', 'Ctrl+J+K', 'Ctrl+Ctrl+J', 'Ctrl++', 'Hyper+J', 'Ctrl+Ç', 'Ctrl+F25', '', 42, null]) {
      assert.notEqual(erroAtalho(ruim), null, String(ruim));
    }
  });

  it('grava a combinação apertada pelo código da tecla (independe do layout)', () => {
    assert.equal(atalhoDoTeclado(tecla('KeyJ', { ctrl: true, shift: true })), 'Ctrl+Shift+J');
    assert.equal(atalhoDoTeclado(tecla('Space', { ctrl: true, alt: true })), 'Ctrl+Alt+Space');
    assert.equal(atalhoDoTeclado(tecla('Digit5', { alt: true })), 'Alt+5');
    assert.equal(atalhoDoTeclado(tecla('F8')), 'F8');
    assert.equal(atalhoDoTeclado(tecla('ArrowUp', { meta: true })), 'Super+Up');
    assert.equal(atalhoDoTeclado(tecla('ControlLeft', { ctrl: true })), null, 'só o modificador ainda');
    assert.equal(atalhoDoTeclado(tecla('ShiftRight', { shift: true })), null);
    // Tudo o que sai daqui e tem modificador forte é aceito pela validação.
    for (const code of ['KeyA', 'Digit0', 'F12', 'Space', 'ArrowLeft', 'Numpad3', 'NumpadAdd', 'Minus', 'Slash', 'Backquote', 'Home']) {
      assert.equal(erroAtalho(atalhoDoTeclado(tecla(code, { ctrl: true }))), null, code);
    }
  });

  it('mostra o atalho em português', () => {
    assert.equal(atalhoLegivel('Ctrl+Shift+J'), 'Ctrl + Shift + J');
    assert.equal(atalhoLegivel('Super+Space'), 'Windows + Espaço');
  });
});
