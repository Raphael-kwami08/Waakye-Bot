import { useEffect, useState } from 'react';
import { apiFetch } from './api.js';

function AddItemForm({ branches, onClose }) {
  const [form, setForm] = useState({ branchId: '', name: '', description: '', price: '', category: 'food' });
  const [saving, setSaving] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setSaving(true);
    await apiFetch('/menu', { method: 'POST', body: JSON.stringify(form) });
    setSaving(false);
    onClose();
  }

  return (
    <form className="add-item-form" onSubmit={submit}>
      <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} required>
        <option value="">Branch…</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
      <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
      <input placeholder="Description (optional)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
      <input placeholder="Price" type="number" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required />
      <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
        <option value="food">Food</option>
        <option value="extra">Extra</option>
        <option value="drink">Drink</option>
      </select>
      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function MenuManager() {
  const [items, setItems] = useState([]);
  const [showAdd, setShowAdd] = useState(false);

  async function load() {
    setItems(await apiFetch('/menu'));
  }
  useEffect(() => {
    load();
  }, []);

  async function toggleAvailable(item) {
    await apiFetch(`/menu/${item.id}`, { method: 'PATCH', body: JSON.stringify({ isAvailable: !item.is_available }) });
    load();
  }

  async function updatePrice(item, value) {
    const price = Number(value);
    if (!price || price === Number(item.price)) return;
    await apiFetch(`/menu/${item.id}`, { method: 'PATCH', body: JSON.stringify({ price }) });
    load();
  }

  const branches = [...new Map(items.map((i) => [i.branch_id, { id: i.branch_id, name: i.branch_name }])).values()];
  const byBranch = items.reduce((acc, it) => {
    (acc[it.branch_name] ||= []).push(it);
    return acc;
  }, {});

  return (
    <div className="menu-manager">
      <button className="btn-add" onClick={() => setShowAdd(true)}>
        + Add Item
      </button>
      {showAdd && (
        <AddItemForm
          branches={branches}
          onClose={() => {
            setShowAdd(false);
            load();
          }}
        />
      )}

      {Object.entries(byBranch).map(([branch, list]) => (
        <div key={branch} className="branch-group">
          <h3>{branch}</h3>
          {list.map((it) => (
            <div key={it.id} className={`menu-row ${it.is_available ? '' : 'sold-out'}`}>
              <div className="menu-row-main">
                <span className="menu-name">{it.name}</span>
                <span className="menu-price-wrap">
                  ₵<input className="menu-price" type="number" step="0.01" defaultValue={it.price} onBlur={(e) => updatePrice(it, e.target.value)} />
                </span>
              </div>
              <button className={`toggle ${it.is_available ? 'on' : 'off'}`} onClick={() => toggleAvailable(it)}>
                {it.is_available ? 'Available' : 'Sold Out'}
              </button>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
