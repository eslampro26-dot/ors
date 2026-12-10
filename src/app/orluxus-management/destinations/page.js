'use client';

import { useState, useEffect } from 'react';
import { cities } from '@/lib/data';

export default function AdminDestinations() {
  const [destinations, setDestinations] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then(res => res.json())
      .then(data => {
        if (data && data.destinations) {
          setDestinations(data.destinations);
        }
        setIsLoading(false);
      })
      .catch(err => {
        console.error('Error fetching destinations:', err);
        setIsLoading(false);
      });
  }, []);

  const handleInputChange = (slug, field, value) => {
    setDestinations(prev => ({
      ...prev,
      [slug]: {
        ...(prev[slug] || {}),
        [field]: value
      }
    }));
  };

  const [uploadError, setUploadError] = useState('');

  const handleImageUpload = async (slug, e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload-image', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setUploadError(`Image upload failed for ${slug}: ${data.error || `HTTP ${res.status}`}`);
        return;
      }
      handleInputChange(slug, 'image', data.url);
    } catch (err) {
      setUploadError(`Image upload failed for ${slug}: ${err?.message || 'network error'}`);
    }
  };

  const saveChanges = async () => {
    setIsSaving(true);
    try {
      // Auto-translate descriptions to all languages
      const translatedDestinations = {};
      
      for (const [slug, data] of Object.entries(destinations)) {
        const sourceText = data.descriptionEn || data.description || '';
        const sourceLang = data.descriptionEn ? 'en' : 'ar';
        
        let translatedDescriptions = {
          descriptionAr: data.descriptionAr || sourceText,
          descriptionEn: data.descriptionEn || sourceText,
          descriptionDe: data.descriptionDe || sourceText,
          descriptionFr: data.descriptionFr || sourceText,
          descriptionEs: data.descriptionEs || sourceText,
          descriptionIt: data.descriptionIt || sourceText,
          descriptionRu: data.descriptionRu || sourceText,
          descriptionTr: data.descriptionTr || sourceText,
          descriptionZh: data.descriptionZh || sourceText,
          descriptionJa: data.descriptionJa || sourceText
        };

        if (sourceText && sourceText.length > 0) {
          try {
            const translateResponse = await fetch('/api/auto-translate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                text: sourceText,
                sourceLang: sourceLang,
                targetLangs: ['ar', 'de', 'fr', 'es', 'it', 'ru', 'tr', 'zh', 'ja']
              })
            });

            if (translateResponse.ok) {
              const translateData = await translateResponse.json();
              if (translateData.success && translateData.translations) {
                translatedDescriptions = {
                  descriptionAr: translateData.translations.ar || sourceText,
                  descriptionEn: sourceText,
                  descriptionDe: translateData.translations.de || sourceText,
                  descriptionFr: translateData.translations.fr || sourceText,
                  descriptionEs: translateData.translations.es || sourceText,
                  descriptionIt: translateData.translations.it || sourceText,
                  descriptionRu: translateData.translations.ru || sourceText,
                  descriptionTr: translateData.translations.tr || sourceText,
                  descriptionZh: translateData.translations.zh || sourceText,
                  descriptionJa: translateData.translations.ja || sourceText
                };
              }
            }
          } catch (err) {
            console.error('Auto-translation failed for destination:', slug, err);
          }
        }

        translatedDestinations[slug] = {
          ...data,
          ...translatedDescriptions
        };
      }

      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ destinations: translatedDestinations }),
      });

      const resData = await res.json().catch(() => ({}));
      if (res.ok && resData.success !== false) {
        setDestinations(translatedDestinations);
        alert('Changes saved and translated to all languages successfully!');
      } else {
        alert(`Error saving changes: ${resData.error || `HTTP ${res.status}`}`);
      }
    } catch (err) {
      console.error('Error saving:', err);
      alert(`Error saving changes: ${err?.message || 'network error'}`);
    }
    setIsSaving(false);
  };

  if (isLoading) {
    return <div style={{ padding: '2rem', color: '#fff' }}>Loading...</div>;
  }

  return (
    <div style={{ padding: '2rem', maxWidth: '1200px', margin: '0 auto', color: '#fff', textAlign: 'left' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
        <div>
          <h2 style={{ fontSize: '2rem', color: 'var(--gold-500)', marginBottom: '0.5rem' }}>Manage Cities &amp; Destinations</h2>
          <p style={{ color: 'var(--text-secondary)' }}>Manage images and descriptions for destinations displayed on the homepage</p>
        </div>
        <button 
          onClick={saveChanges} 
          disabled={isSaving}
          className="btn btn-primary"
          style={{ padding: '0.8rem 2rem', fontSize: '1.1rem' }}
        >
          {isSaving ? 'Saving...' : '💾 Save Changes'}
        </button>
      </div>

      {uploadError && (
        <div style={{ background: 'rgba(220,38,38,0.15)', border: '1px solid rgba(220,38,38,0.5)', color: '#fca5a5', padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1.5rem' }}>
          {uploadError}
        </div>
      )}

      <div style={{ display: 'grid', gap: '2rem' }}>
        {cities.map(city => {
          const currentData = destinations[city.slug] || {};
          const displayImage = currentData.image || city.image;
          const displayDescAr = currentData.descriptionAr !== undefined ? currentData.descriptionAr : city.descriptionAr;
          const displayDescEn = currentData.descriptionEn !== undefined ? currentData.descriptionEn : city.descriptionEn;
          
          const imageUrl = displayImage;

          return (
            <div key={city.slug} className="glass-card" style={{ padding: '1.5rem', display: 'flex', gap: '2rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              
              {/* Image Preview and Upload */}
              <div style={{ flex: '1 1 300px' }}>
                <h3 style={{ color: 'var(--gold-400)', marginBottom: '1rem', fontSize: '1.2rem' }}>
                  {city.emoji} {city.nameEn} ({city.nameAr})
                </h3>
                
                <div style={{ 
                  width: '100%', 
                  height: '200px', 
                  borderRadius: '12px',
                  backgroundImage: `url(${imageUrl})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  marginBottom: '1rem',
                  border: '1px solid var(--border-medium)'
                }} />
                
                <label style={{ display: 'block', marginBottom: '0.5rem' }}>City Cover Image:</label>
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={(e) => handleImageUpload(city.slug, e)}
                  style={{ width: '100%', background: 'rgba(255,255,255,0.05)', padding: '0.5rem', borderRadius: '8px' }}
                />
              </div>

              {/* Descriptions - Multiple Languages */}
              <div style={{ flex: '2 1 400px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.5rem', fontSize: '1.1rem' }}>
                  🌍 Descriptions (Auto-translated to 10 languages)
                </h4>
                
                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--gold-400)', fontWeight: 'bold' }}>
                    🇬🇧 English (Primary - used for auto-translation)
                  </label>
                  <textarea 
                    value={displayDescEn}
                    onChange={(e) => handleInputChange(city.slug, 'descriptionEn', e.target.value)}
                    dir="ltr"
                    placeholder="Enter English description..."
                    style={{ 
                      width: '100%', 
                      background: 'rgba(255,255,255,0.05)', 
                      border: '1px solid var(--border-medium)',
                      color: '#fff',
                      padding: '1rem',
                      borderRadius: '8px',
                      minHeight: '100px',
                      fontFamily: 'var(--font-en)',
                      resize: 'vertical'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>🇸🇦 Arabic</label>
                  <textarea 
                    value={displayDescAr}
                    onChange={(e) => handleInputChange(city.slug, 'descriptionAr', e.target.value)}
                    dir="rtl"
                    placeholder="Description..."
                    style={{ 
                      width: '100%', 
                      background: 'rgba(255,255,255,0.05)', 
                      border: '1px solid var(--border-medium)',
                      color: '#fff',
                      padding: '1rem',
                      borderRadius: '8px',
                      minHeight: '80px',
                      fontFamily: 'inherit',
                      resize: 'vertical'
                    }}
                  />
                </div>

                {/* Other Languages - Compact Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.8rem' }}>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇩🇪 German</label>
                    <textarea
                      value={currentData.descriptionDe || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionDe', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇫🇷 French</label>
                    <textarea
                      value={currentData.descriptionFr || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionFr', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇪🇸 Spanish</label>
                    <textarea
                      value={currentData.descriptionEs || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionEs', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇮🇹 Italian</label>
                    <textarea
                      value={currentData.descriptionIt || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionIt', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇷🇺 Russian</label>
                    <textarea
                      value={currentData.descriptionRu || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionRu', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇹🇷 Turkish</label>
                    <textarea
                      value={currentData.descriptionTr || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionTr', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇨🇳 Chinese</label>
                    <textarea
                      value={currentData.descriptionZh || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionZh', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', marginBottom: '0.3rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>🇯🇵 Japanese</label>
                    <textarea
                      value={currentData.descriptionJa || ''}
                      onChange={(e) => handleInputChange(city.slug, 'descriptionJa', e.target.value)}
                      style={{ width: '100%', minHeight: '50px', background: 'rgba(255,255,255,0.05)', color: '#fff', border: '1px solid var(--border-medium)', borderRadius: '6px', padding: '0.5rem', fontSize: '0.85rem', fontFamily: 'var(--font-en)' }}
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
