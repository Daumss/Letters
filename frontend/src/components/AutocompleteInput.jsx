import React, { useState, useRef, useEffect } from 'react';

export default function AutocompleteInput({
  inputRef,
  value,
  onChange,
  onSelectOption,
  onFocus,
  options = [],
  placeholder,
  inputMode = 'text',
  maxLength,
  required = false,
  style,
  filterMode = 'includes', // 'includes' | 'prefix' | 'none'
}) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const query = String(value ?? '').trim().toLowerCase();
  const normalizedOptions = (Array.isArray(options) ? options : []).map((opt) =>
    typeof opt === 'string' || typeof opt === 'number'
      ? { id: String(opt), label: String(opt) }
      : opt
  );

  const filteredOptions = normalizedOptions.filter((opt) => {
    if (!query || filterMode === 'none') return true;
    const label = String(opt.label ?? '').toLowerCase();
    return filterMode === 'prefix' ? label.startsWith(query) : label.includes(query);
  });

  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <input
        ref={inputRef}
        type="text"
        inputMode={inputMode}
        maxLength={maxLength}
        placeholder={placeholder}
        value={value}
        required={required}
        style={style}
        onFocus={(e) => {
          setOpen(true);
          onFocus?.(e);
        }}
        onChange={(e) => {
          onChange(e);
          setOpen(true);
        }}
      />

      {open && filteredOptions.length > 0 && (
        <ul
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            background: '#ffffff',
            color: '#0f172a',
            border: '1px solid #cbd5e1',
            borderRadius: '8px',
            listStyle: 'none',
            margin: '4px 0 0 0',
            padding: 0,
            maxHeight: '116px',
            overflowY: 'auto',
            zIndex: 20,
            boxShadow: '0 6px 16px rgba(0, 0, 0, 0.14)',
          }}
        >
          {filteredOptions.map((opt) => (
            <li
              key={opt.id}
              style={{
                padding: '8px 12px',
                cursor: 'pointer',
                borderBottom: '1px solid #f1f5f9',
                fontSize: '14px',
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectOption(opt);
                setOpen(false);
              }}
            >
              {opt.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

