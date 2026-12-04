'use client';

import { useState, useEffect } from 'react';
import styles from './page.module.css';
import { getPromoCodes, addPromoCode, deletePromoCode, savePromoCodes, getAgents } from '@/lib/db.firebase';

export default function AdminPromoCodes() {
  const [searchTerm, setSearchTerm] = useState('');
  const [promoCodes, setPromoCodes] = useState([]);
  const [agents, setAgents] = useState([]);
  
  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState(null); // null = create mode, object = edit mode
  const [isSaving, setIsSaving] = useState(false);

  // Form fields
  const [codeStr, setCodeStr] = useState('');
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [discountType, setDiscountType] = useState('percentage');
  const [discountValue, setDiscountValue] = useState('10');
  const [maxUses, setMaxUses] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  const loadData = async () => {
    try {
      const codes = await getPromoCodes();
      const agentsList = await getAgents();
      setPromoCodes(codes || []);
      setAgents(agentsList || []);
    } catch (e) {
      console.error('Error loading promo codes page data', e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const resetForm = () => {
    setCodeStr('');
    setSelectedAgentId('');
    setDiscountType('percentage');
    setDiscountValue('10');
    setMaxUses('');
    setExpiryDate('');
    setEditingCode(null);
  };

  const openCreateModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const openEditModal = (promo) => {
    setEditingCode(promo);
    setCodeStr(promo.code);
    setSelectedAgentId(promo.agentId ? String(promo.agentId) : '');
    setDiscountType(promo.discountType || 'percentage');
    setDiscountValue(String(promo.discountValue || '10'));
    setMaxUses(promo.maxUses ? String(promo.maxUses) : '');
    setExpiryDate(promo.expiryDate || '');
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!codeStr) {
      alert('Please enter a promo code string first!');
      return;
    }

    setIsSaving(true);
    try {
      const agentIdVal = selectedAgentId ? parseInt(selectedAgentId, 10) : null;
      const maxUsesVal = maxUses ? parseInt(maxUses, 10) : null;
      const newCodeStr = codeStr.trim().toUpperCase();
      const duplicateCode = (promoCodes || []).some(p =>
        String(p.code || '').trim().toUpperCase() === newCodeStr &&
        (!editingCode || String(p.id) !== String(editingCode.id))
      );
      if (duplicateCode) {
        alert(`❌ Promo code "${newCodeStr}" already exists! Duplicate promo codes are not allowed.`);
        setIsSaving(false);
        return;
      }

      if (editingCode) {
        // ─── EDIT MODE ───────────────────────────────────────────
        const codes = await getPromoCodes();
        // Find by original code (editingCode.code)
        const idx = (codes || []).findIndex(c => c.code === editingCode.code);
        if (idx === -1) {
          alert('Promo code not found!');
          return;
        }

        // If code string changed, check that the new code doesn't already exist
        if (newCodeStr !== editingCode.code) {
          const duplicate = (codes || []).find(c => c.code === newCodeStr);
          if (duplicate) {
            alert(`A promo code "${newCodeStr}" already exists! Please choose a different code.`);
            return;
          }
        }

        codes[idx] = {
          ...codes[idx],
          code: newCodeStr,
          agentId: agentIdVal,
          discountType,
          discountValue: parseFloat(discountValue) || 0,
          maxUses: maxUsesVal,
          expiryDate: expiryDate || null,
          updatedAt: new Date().toISOString(),
        };

        await savePromoCodes(codes);
        alert(`✅ Promo code "${newCodeStr}" updated successfully!`);
      } else {
        // ─── CREATE MODE ─────────────────────────────────────────
        const result = await addPromoCode({
          code: newCodeStr,
          agentId: agentIdVal,
          discountType,
          discountValue: parseFloat(discountValue) || 0,
          maxUses: maxUsesVal,
          expiryDate: expiryDate || null,
          createdBy: 'admin'
        });

        if (result.error) {
          alert(result.error);
          return;
        }

        alert(`✅ Promo code "${newCodeStr}" created successfully!`);
      }

      setIsModalOpen(false);
      resetForm();
      await loadData();
    } catch (err) {
      console.error('Error saving promo:', err);
      alert('❌ Failed to save promo code!');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (promo) => {
    try {
      const codes = await getPromoCodes();
      const idx = (codes || []).findIndex(c =>
        (promo.id && c.id === promo.id) || (!promo.id && c.code === promo.code)
      );
      if (idx !== -1) {
        codes[idx].isActive = !codes[idx].isActive;
        await savePromoCodes(codes);
        await loadData();
      }
    } catch (err) {
      console.error('Error toggling promo code status:', err);
      alert('Error updating promo code status!');
    }
  };

  const handleDeletePromo = async (promo) => {
    if (confirm(`Are you sure you want to permanently delete promo code "${promo.code}"?`)) {
      try {
        const success = await deletePromoCode(promo.code, promo.id);
        if (success) {
          alert('Promo code deleted successfully!');
          await loadData();
        } else {
          alert('Failed to delete promo code!');
        }
      } catch (err) {
        console.error('Error deleting promo code:', err);
        alert('An error occurred while deleting promo code!');
      }
    }
  };

  const q = searchTerm.trim().toLowerCase();
  const filteredCodes = promoCodes.filter(c => {
    if (!q) return true;
    const owner = c.agentId ? agents.find(a => String(a.id) === String(c.agentId)) : null;
    return (c.code || '').toLowerCase().includes(q) ||
      (c.agentName || '').toLowerCase().includes(q) ||
      (owner?.name || '').toLowerCase().includes(q) ||
      (owner?.username || '').toLowerCase().includes(q) ||
      (owner?.email || '').toLowerCase().includes(q);
  });

  const inputStyle = {
    padding: '0.8rem 1rem',
    borderRadius: 'var(--radius-md)',
    border: '1px solid var(--border-medium)',
    background: 'var(--bg-primary)',
    color: 'var(--text-primary)',
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-xl)', textAlign: 'left' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ color: 'var(--text-primary)', fontWeight: '800' }}>Promo Codes Management</h2>
          <p style={{ color: 'var(--text-secondary)' }}>Create, edit, and manage promo codes. Assign to agents and track usage.</p>
        </div>
        <button className="btn btn-primary" onClick={openCreateModal}>
          <span>➕</span> Create New Promo Code
        </button>
      </div>

      {/* Search Bar */}
      <div className="glass-card" style={{ display: 'flex', flexWrap: 'wrap', gap: '1.2rem', alignItems: 'center', padding: '1.5rem' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '280px' }}>
          <input
            type="text"
            placeholder="Search by code or agent name..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ ...inputStyle, padding: '0.8rem 1rem' }}
          />
        </div>
        <span style={{ color: 'var(--text-tertiary)', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
          {filteredCodes.length} code{filteredCodes.length !== 1 ? 's' : ''}
        </span>
      </div>

      {/* Promo Codes Table */}
      <div className="glass-card animate-fade-in-up" style={{ padding: '1.25rem 1rem' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border-subtle)' }}>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Code / Coupon</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Owner (Agent)</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Discount Type</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Discount Value</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Uses</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Max Limit</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Expiration Date</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold' }}>Status</th>
                <th style={{ padding: '0.75rem 0.65rem', color: 'var(--text-secondary)', fontWeight: 'bold', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCodes.map((promo, idx) => {
                const owner = agents.find(a => a.id === promo.agentId || a.id === parseInt(promo.agentId, 10));
                return (
                  <tr key={promo.id || `${promo.code}_${idx}`} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)', transition: 'background 0.15s' }}
                    onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
                    onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                  >
                    <td style={{ padding: '0.8rem 0.65rem' }}>
                      <span style={{ background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)', padding: '4px 8px', borderRadius: '6px', fontSize: '12px', fontWeight: '800', color: 'var(--gold-400)', fontFamily: 'var(--font-en)', whiteSpace: 'nowrap' }}>
                        {promo.code}
                      </span>
                    </td>
                    <td style={{ padding: '0.8rem 0.65rem' }}>
                      {owner ? (
                        <strong>{owner.name} <span style={{ color: 'var(--text-tertiary)', fontSize: '10px', fontFamily: 'var(--font-en)' }}>(AG-{owner.id})</span></strong>
                      ) : (
                        <span style={{ color: 'var(--text-tertiary)', fontStyle: 'italic', fontSize: '12px' }}>General (Direct Admin)</span>
                      )}
                    </td>
                    <td style={{ padding: '0.8rem 0.65rem' }}>
                      {promo.discountType === 'percentage' ? 'Percentage (%)' : 'Fixed Amount (EGP)'}
                    </td>
                    <td style={{ padding: '0.8rem 0.65rem', fontFamily: 'var(--font-en)', fontWeight: 'bold', color: 'var(--gold-400)' }}>
                      {promo.discountType === 'percentage' ? `${promo.discountValue}%` : `EGP ${promo.discountValue}`}
                    </td>
                    <td style={{ padding: '0.8rem 0.65rem', fontFamily: 'var(--font-en)' }}>{promo.usedCount || 0}</td>
                    <td style={{ padding: '0.8rem 0.65rem', fontFamily: 'var(--font-en)' }}>{promo.maxUses || 'Unlimited'}</td>
                    <td style={{ padding: '0.8rem 0.65rem' }}>{promo.expiryDate || <span style={{ color: 'var(--text-tertiary)' }}>No Expiration</span>}</td>
                    <td style={{ padding: '0.8rem 0.65rem' }}>
                      <span className={`badge badge-${promo.isActive ? 'emerald' : 'coral'}`}>
                        {promo.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td style={{ padding: '0.8rem 0.65rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center', flexWrap: 'nowrap' }}>
                        {/* EDIT BUTTON */}
                        <button
                          onClick={() => openEditModal(promo)}
                          title="Edit Promo Code"
                          style={{ background: 'rgba(251,191,36,0.1)', color: 'var(--gold-400)', border: '1px solid rgba(251,191,36,0.3)', borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: '600', transition: 'all 0.15s', whiteSpace: 'nowrap' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'rgba(251,191,36,0.2)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'rgba(251,191,36,0.1)'}
                        >
                          ✏️ Edit
                        </button>
                        {/* TOGGLE ACTIVE */}
                        <button
                          onClick={() => handleToggleActive(promo)}
                          title={promo.isActive ? 'Disable Code' : 'Activate Code'}
                          style={{ background: 'var(--bg-tertiary)', color: 'var(--text-primary)', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', transition: 'all 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.1)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'var(--bg-tertiary)'}
                        >
                          {promo.isActive ? '⏸️' : '▶️'}
                        </button>
                        {/* DELETE */}
                        <button
                          onClick={() => handleDeletePromo(promo)}
                          title="Delete Code Permanently"
                          style={{ background: 'rgba(239,68,68,0.08)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '6px', padding: '5px 10px', cursor: 'pointer', transition: 'all 0.15s' }}
                          onMouseEnter={e => e.currentTarget.style.background = 'rgba(239,68,68,0.18)'}
                          onMouseLeave={e => e.currentTarget.style.background = 'rgba(239,68,68,0.08)'}
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredCodes.length === 0 && (
                <tr>
                  <td colSpan="9" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    {searchTerm ? '❌ No promo codes match your search.' : '📭 No promo codes yet. Create your first one!'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.4)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999999,
          textAlign: 'left',
          padding: '1rem',
        }}
          onClick={e => { if (e.target === e.currentTarget) { setIsModalOpen(false); resetForm(); } }}
        >
          <div style={{
            width: '100%',
            maxWidth: '520px',
            background: '#FFFFFF',
            borderRadius: '16px',
            border: `1px solid ${editingCode ? 'rgba(251,191,36,0.5)' : 'var(--border-medium)'}`,
            boxShadow: '0 20px 50px rgba(0,0,0,0.15)',
            padding: '2.5rem',
            maxHeight: '90vh',
            overflowY: 'auto',
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.8rem' }}>
              <h3 style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                {editingCode ? `✏️ Edit: ${editingCode.code}` : '➕ Create New Promo Code'}
              </h3>
              <button
                onClick={() => { setIsModalOpen(false); resetForm(); }}
                style={{ fontSize: '1.5rem', color: 'var(--text-secondary)', cursor: 'pointer', background: 'none', border: 'none', lineHeight: 1 }}
              >×</button>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              {/* Code String */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>
                  Promo Code String *
                </label>
                <input
                  type="text"
                  value={codeStr}
                  onChange={(e) => setCodeStr(e.target.value)}
                  placeholder="e.g. SUMMER10"
                  required
                  style={{ ...inputStyle, textAlign: 'center', fontWeight: 'bold', textTransform: 'uppercase', fontFamily: 'var(--font-en)', letterSpacing: '1px' }}
                />
              </div>

              {/* Agent */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>
                  Link Code to Agent (Optional)
                </label>
                <select
                  value={selectedAgentId}
                  onChange={(e) => setSelectedAgentId(e.target.value)}
                  style={inputStyle}
                >
                  <option value="">General promo code (Direct Admin)</option>
                  {agents.map(a => (
                    <option key={a.id} value={a.id}>{a.name} (AG-{a.id})</option>
                  ))}
                </select>
              </div>

              {/* Discount Type + Value */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Discount Type</label>
                  <select value={discountType} onChange={(e) => setDiscountType(e.target.value)} style={inputStyle}>
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed Amount (EGP)</option>
                  </select>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>
                    Discount Value * {discountType === 'percentage' ? '(%)' : '(EGP)'}
                  </label>
                  <input
                    type="number"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    placeholder="10"
                    required
                    min="1"
                    max={discountType === 'percentage' ? '100' : undefined}
                    style={{ ...inputStyle, fontFamily: 'var(--font-en)' }}
                  />
                </div>
              </div>

              {/* Max Uses + Expiry */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Max Uses</label>
                  <input
                    type="number"
                    value={maxUses}
                    onChange={(e) => setMaxUses(e.target.value)}
                    placeholder="Unlimited"
                    min="1"
                    style={{ ...inputStyle, fontFamily: 'var(--font-en)' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Expiration Date</label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    min={new Date().toISOString().split('T')[0]}
                    style={{ ...inputStyle, fontFamily: 'var(--font-en)' }}
                  />
                </div>
              </div>

              {/* Editing info bar */}
              {editingCode && (
                <div style={{ background: 'rgba(251,191,36,0.06)', border: '1px solid rgba(251,191,36,0.2)', borderRadius: '8px', padding: '0.6rem 1rem', fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                  ℹ️ Currently used: <strong style={{ color: 'var(--gold-400)' }}>{editingCode.usedCount || 0}</strong> times &nbsp;•&nbsp; Created by: {editingCode.createdBy || 'admin'}
                </div>
              )}

              {/* Buttons */}
              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1, padding: '0.85rem', opacity: isSaving ? 0.7 : 1 }}
                  disabled={isSaving}
                >
                  {isSaving ? '⏳ Saving...' : (editingCode ? '💾 Save Changes' : '✅ Create Code')}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => { setIsModalOpen(false); resetForm(); }}
                  style={{ flex: 1, padding: '0.85rem' }}
                  disabled={isSaving}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
