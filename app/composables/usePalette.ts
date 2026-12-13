// The command palette's open state, shared by the header button, the shortcut and the palette.
export function usePalette() {
  const open = useState('palette:open', () => false)
  return { open }
}
