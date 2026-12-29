// One import point for UI code: `import { html, useState } from '/os/lib.js'`.
import { h, render, Component, Fragment, createContext, createRef, cloneElement, toChildArray } from 'preact';
import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  useContext,
  useReducer,
  useId,
} from 'preact/hooks';
import htm from 'htm';

export const html = htm.bind(h);
export {
  h,
  render,
  Component,
  Fragment,
  createContext,
  createRef,
  cloneElement,
  toChildArray,
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  useMemo,
  useCallback,
  useContext,
  useReducer,
  useId,
};
