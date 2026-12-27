import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, UserRound, Wrench } from 'lucide-react';
import { toQuery } from '../lib/api';
import { CATEGORY_ICONS } from '../lib/category-icons';
import { useApi } from '../lib/useApi';

/** Search across services and providers. The arrow keys move through the results. */
export default function SearchDialog({ categories, onClose }) {
  const ref = useRef(null);
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');
  const { data } = useApi(query ? `/search${toQuery({ q: query })}` : null);

  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  // Waits for a pause in typing, so each letter is not its own request.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 180);
    return () => clearTimeout(timer);
  }, [text]);

  const onKeyDown = (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const stops = [...ref.current.querySelectorAll('input, a')];
    const next = stops.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
    stops.at(next % stops.length).focus();
  };

  const nothing = query && data && !data.services.length && !data.providers.length;
  return (
    <dialog
      ref={ref} className="search-dialog" aria-label="Search" onKeyDown={onKeyDown}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => (e.target === ref.current || e.target.closest('a')) && onClose()}
    >
      <div>
        <form onSubmit={(e) => { e.preventDefault(); ref.current.querySelector('a')?.click(); }}>
          <Search size={18} strokeWidth={1.75} aria-hidden="true" />
          <input type="search" autoFocus aria-label="Search services and providers" placeholder="Search services and providers" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} />
          <button type="button" onClick={onClose}>Close</button>
        </form>
        <div className="search-results">
          {!query && (
            <Group title="Categories">
              {categories.map((c) => <Result key={c.slug} to={`/services?category=${c.slug}`} icon={CATEGORY_ICONS[c.slug]} title={c.name} />)}
            </Group>
          )}
          {query && data?.services.length > 0 && (
            <Group title="Services">
              {data.services.map((s) => <Result key={s.slug} to={`/services/${s.slug}`} icon={Wrench} title={s.name} note={s.category} />)}
            </Group>
          )}
          {query && data?.providers.length > 0 && (
            <Group title="Providers">
              {data.providers.map((p) => <Result key={p.id} to={`/providers/${p.id}`} icon={UserRound} title={p.name} note={`${p.area}, ${p.city}`} />)}
            </Group>
          )}
          <p role="status">{nothing && `Nothing matches “${query}”. Try a service, a name or an area.`}</p>
        </div>
      </div>
    </dialog>
  );
}

function Group({ title, children }) {
  return <section><h2>{title}</h2><ul>{children}</ul></section>;
}

function Result({ to, icon: Icon = Wrench, title, note }) {
  return <li><Link to={to}><Icon size={17} strokeWidth={1.6} aria-hidden="true" /><span>{title}</span>{note && <span className="soft">{note}</span>}</Link></li>;
}
