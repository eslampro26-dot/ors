'use client';

import { useState, useEffect } from 'react';
import styles from '../page.module.css';

export default function AdminReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingReview, setEditingReview] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadReviews = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/reviews', { cache: 'no-store' });
      const data = await res.json();
      setReviews(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Error loading reviews:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
  }, []);

  const handleModerate = async (id, status) => {
    try {
      const res = await fetch('/api/reviews', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id, status })
      });
      if (res.ok) {
        setReviews(prev => prev.map(r => r.id === id ? { ...r, status } : r));
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.error || 'Failed to update review status');
      }
    } catch {
      alert('Error updating review status');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this review?')) return;
    try {
      const res = await fetch('/api/reviews?id=' + encodeURIComponent(id), {
        method: 'DELETE',
        credentials: 'include'
      });
      if (res.ok) {
        setReviews(prev => prev.filter(r => r.id !== id));
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.error || 'Failed to delete review');
      }
    } catch {
      alert('Error deleting review');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingReview?.id) return;
    setSaving(true);
    try {
      const res = await fetch('/api/reviews', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: editingReview.id,
          name: editingReview.name,
          country: editingReview.country,
          text: editingReview.text,
          rating: Number(editingReview.rating) || 5
        })
      });
      if (res.ok) {
        setReviews(prev => prev.map(r => r.id === editingReview.id ? { ...r, ...editingReview } : r));
        setEditingReview(null);
      } else {
        const d = await res.json().catch(() => ({}));
        alert(d.error || 'Failed to update review');
      }
    } catch {
      alert('Error updating review');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ padding: '1.5rem' }}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>⭐ Manage Guest Reviews</h1>
          <p className={styles.subtitle}>Edit or delete customer reviews displayed on the public Reviews page</p>
        </div>
        <button type="button" onClick={loadReviews} className="btn btn-secondary">
          🔄 Refresh
        </button>
      </div>

      {loading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading reviews...</div>
      ) : reviews.length === 0 ? (
        <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          No reviews found.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.2rem' }}>
          {reviews.map((review) => (
            <div key={review.id} className="glass-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.8rem', border: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div>
                  <strong style={{ color: 'var(--text-primary)', fontSize: '1.05rem' }}>{review.name}</strong>
                  {review.status === 'pending' && (
                    <span style={{ marginLeft: '8px', padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: 'rgba(245,158,11,0.15)', color: '#f59e0b', border: '1px solid rgba(245,158,11,0.4)' }}>PENDING</span>
                  )}
                  {review.status === 'rejected' && (
                    <span style={{ marginLeft: '8px', padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: 'rgba(239,68,68,0.15)', color: '#f87171', border: '1px solid rgba(239,68,68,0.4)' }}>REJECTED</span>
                  )}
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
                    {review.country || 'Guest'} {review.date ? `· ${review.date}` : ''}
                  </div>
                </div>
                <span style={{ color: 'var(--gold-400)', fontSize: '1rem', whiteSpace: 'nowrap' }}>
                  {'★'.repeat(Math.max(1, review.rating || 5))}
                </span>
              </div>

              {(review.images?.length > 0 || review.image) && (
                <div style={{ display: 'flex', gap: '6px', overflowX: 'auto' }}>
                  {(review.images?.length > 0 ? review.images : [review.image]).map((img, i) => (
                    <img key={i} src={img} alt="" style={{ width: '72px', height: '56px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-subtle)' }} />
                  ))}
                </div>
              )}

              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.55, margin: 0, flex: 1 }}>
                &ldquo;{review.text}&rdquo;
              </p>

              <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end', paddingTop: '0.6rem', borderTop: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                {review.status !== 'approved' && (
                  <button
                    type="button"
                    onClick={() => handleModerate(review.id, 'approved')}
                    style={{ padding: '6px 12px', fontSize: '0.82rem', borderRadius: '8px', border: '1px solid rgba(16,185,129,0.45)', background: 'rgba(16,185,129,0.12)', color: '#34d399', cursor: 'pointer', fontWeight: '600' }}
                  >
                    ✓ Approve
                  </button>
                )}
                {review.status !== 'rejected' && (
                  <button
                    type="button"
                    onClick={() => handleModerate(review.id, 'rejected')}
                    style={{ padding: '6px 12px', fontSize: '0.82rem', borderRadius: '8px', border: '1px solid rgba(245,158,11,0.45)', background: 'rgba(245,158,11,0.12)', color: '#fbbf24', cursor: 'pointer', fontWeight: '600' }}
                  >
                    ✕ Reject
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setEditingReview({ ...review })}
                  style={{ padding: '6px 12px', fontSize: '0.82rem', borderRadius: '8px', border: '1px solid rgba(251,191,36,0.45)', background: 'rgba(251,191,36,0.12)', color: '#fbbf24', cursor: 'pointer', fontWeight: '600' }}
                >
                  ✏️ Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(review.id)}
                  style={{ padding: '6px 12px', fontSize: '0.82rem', borderRadius: '8px', border: '1px solid rgba(239,68,68,0.45)', background: 'rgba(239,68,68,0.12)', color: '#f87171', cursor: 'pointer', fontWeight: '600' }}
                >
                  🗑️ Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {editingReview && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <form onSubmit={handleSaveEdit} className="glass-card" style={{ width: '100%', maxWidth: '480px', padding: '1.5rem', background: 'var(--bg-primary)', border: '1px solid var(--gold-500)', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3 style={{ margin: 0, color: 'var(--gold-400)' }}>✏️ Edit Review</h3>
            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Guest Name</label>
              <input
                type="text"
                value={editingReview.name || ''}
                onChange={e => setEditingReview(prev => ({ ...prev, name: e.target.value }))}
                required
                style={{ width: '100%', padding: '10px', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-medium)', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Country</label>
              <input
                type="text"
                value={editingReview.country || ''}
                onChange={e => setEditingReview(prev => ({ ...prev, country: e.target.value }))}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-medium)', color: '#fff' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Rating</label>
              <select
                value={editingReview.rating || 5}
                onChange={e => setEditingReview(prev => ({ ...prev, rating: Number(e.target.value) }))}
                style={{ width: '100%', padding: '10px', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-medium)', color: '#fff' }}
              >
                {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} Stars</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: '4px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Review Text</label>
              <textarea
                rows={4}
                value={editingReview.text || ''}
                onChange={e => setEditingReview(prev => ({ ...prev, text: e.target.value }))}
                required
                style={{ width: '100%', padding: '10px', borderRadius: '8px', background: 'rgba(255,255,255,0.06)', border: '1px solid var(--border-medium)', color: '#fff', resize: 'vertical' }}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.8rem', justifyContent: 'flex-end' }}>
              <button type="button" onClick={() => setEditingReview(null)} className="btn btn-secondary">Cancel</button>
              <button type="submit" disabled={saving} className="btn btn-primary">{saving ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
