'use client';

import { useState, useEffect } from 'react';
import styles from './page.module.css';
import { getAgents, addAgent, updateAgent, updateAgentDetailed, resetAgentPassword, deleteAgent, getBookings, addPromoCode } from '@/lib/db';
import { AGENT_ACTIVE, AGENT_SUSPENDED, isAgentActive, isAgentSuspended, nextAgentStatus, passwordForUpdate } from '@/lib/agentAuth';
import { tierConfig } from '@/lib/data';

export default function AdminAgents() {
  const [viewMode, setViewMode] = useState('table'); // table or tree
  const [searchTerm, setSearchTerm] = useState('');
  const [tierFilter, setTierFilter] = useState('All Tiers');
  const [statusFilter, setStatusFilter] = useState('All Statuses');
  const [agents, setAgents] = useState([]);
  const [bookings, setBookings] = useState([]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState(null);
  const [newAgentName, setNewAgentName] = useState('');
  const [newAgentEmail, setNewAgentEmail] = useState('');
  const [newAgentUsername, setNewAgentUsername] = useState('');
  const [newAgentPassword, setNewAgentPassword] = useState('');
  const [newAgentTier, setNewAgentTier] = useState('bronze');
  const [newAgentPromo, setNewAgentPromo] = useState('');
  const [parentAgentId, setParentAgentId] = useState('');
  // New fields
  const [newAgentPhone, setNewAgentPhone] = useState('');
  const [newAgentBank, setNewAgentBank] = useState('');
  const [newAgentCountry, setNewAgentCountry] = useState('');
  const [newAgentPartnerId, setNewAgentPartnerId] = useState('');
  const [newAgentPhoto, setNewAgentPhoto] = useState('');
  const [newAgentJoinDate, setNewAgentJoinDate] = useState(new Date().toISOString().split('T')[0]);
  const [newAgentPromoDiscount, setNewAgentPromoDiscount] = useState(10);
  const [newAgentAnnualTarget, setNewAgentAnnualTarget] = useState('96000');
  const [newAgentAnnualBonus, setNewAgentAnnualBonus] = useState('2500');
  const [newAgentAnnualTransferred, setNewAgentAnnualTransferred] = useState(false);
  
  // Details Modal State
  const [selectedAgentDetails, setSelectedAgentDetails] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  // Credentials shown exactly once, right after they are issued.
  const [credentials, setCredentials] = useState(null);
  const [copied, setCopied] = useState(false);

  const loadData = async () => {
    try {
      const allAgents = await getAgents();
      const allBookings = await getBookings();
      
      // Calculate dynamic sales for each agent based on their active bookings
      const updatedAgents = (allAgents || []).map(agent => {
        const agentBookings = (allBookings || []).filter(b => b.agentId === agent.id && b.status !== 'cancelled' && b.status !== 'Cancelled');
        const salesTotal = agentBookings.reduce((sum, b) => sum + b.finalAmount, 0);
        const subCount = (allAgents || []).filter(a => a.parentId === agent.id || a.parentId === agent.id.toString()).length;
        
        return {
          ...agent,
          sales: salesTotal,
          subAgents: subCount
        };
      });

      setAgents(updatedAgents);
      setBookings(allBookings || []);
    } catch (e) {
      console.error('Error loading admin agents data', e);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Handle Edit Click
  const handleEditAgentClick = (agent) => {
    setEditingAgent(agent);
    setNewAgentName(agent.name || '');
    setNewAgentEmail(agent.email || '');
    setNewAgentUsername(agent.username || '');
    setNewAgentPassword(agent.password || '');
    setNewAgentTier(agent.tier || 'bronze');
    setNewAgentPromo(agent.promoCodes?.[0] || '');
    setNewAgentPromoDiscount(agent.promoDiscount || 10);
    setParentAgentId(agent.parentId ? String(agent.parentId) : '');
    setNewAgentPhone(agent.phone || '');
    setNewAgentBank(agent.bankAccount || '');
    setNewAgentCountry(agent.country || '');
    setNewAgentPartnerId(agent.partnerId || '');
    setNewAgentPhoto(agent.photo || '');
    setNewAgentJoinDate(agent.joinDate || new Date().toISOString().split('T')[0]);
    setNewAgentAnnualTarget(String(agent.annualTarget ?? 96000));
    setNewAgentAnnualBonus(String(agent.annualBonusAmount ?? 2500));
    setNewAgentAnnualTransferred(Boolean(agent.annualBonusTransferred));
    setIsModalOpen(true);
  };

  // Handle Delete Agent
  const handleDeleteAgent = async (id) => {
    if (!confirm('⚠️ Are you sure you want to permanently delete this agent?')) return;
    try {
      const success = await deleteAgent(id);
      if (success) {
        alert('Agent deleted successfully!');
        await loadData();
      } else {
        alert('❌ Failed to delete agent from server.');
      }
    } catch (e) {
      console.error('Error deleting agent:', e);
      alert('❌ Failed to delete agent!');
    }
  };

  // Handle Add / Edit Agent Submission
  const handleAddAgent = async (e) => {
    e.preventDefault();
    // The password is generated by the server on create and is optional on
    // edit (empty means keep the stored one), so it is not required here.
    if (!newAgentName || !newAgentEmail || !newAgentUsername) {
      alert('Please fill in the name, email and username.');
      return;
    }

    try {
      // Verify username, password, and promo code uniqueness
      const isTaken = agents.some(a => 
        a.username.toLowerCase() === newAgentUsername.trim().toLowerCase() && 
        (!editingAgent || String(a.id) !== String(editingAgent.id))
      );
      if (isTaken) {
        alert('❌ This username is already taken! Duplicate usernames are not allowed.');
        return;
      }

      const cleanPromo = newAgentPromo.trim().toUpperCase();
      if (cleanPromo) {
        const isPromoTaken = agents.some(a =>
          Array.isArray(a.promoCodes) &&
          a.promoCodes.some(c => String(c || '').trim().toUpperCase() === cleanPromo) &&
          (!editingAgent || String(a.id) !== String(editingAgent.id))
        );
        if (isPromoTaken) {
          alert(`❌ Promo code "${cleanPromo}" already exists! Duplicate promo codes are not allowed.`);
          return;
        }
      }

      const parentIdParsed = parentAgentId ? parseInt(parentAgentId, 10) : null;

      const agentData = {
        name: newAgentName,
        email: newAgentEmail,
        username: newAgentUsername.trim().toLowerCase(),
        tier: newAgentTier,
        parentId: parentIdParsed,
        promoCodes: cleanPromo ? [cleanPromo] : [],
        promoDiscount: Number(newAgentPromoDiscount) || 10,
        phone: newAgentPhone,
        bankAccount: newAgentBank,
        country: newAgentCountry,
        partnerId: newAgentPartnerId || `PRT-${Date.now().toString().slice(-6)}`,
        photo: newAgentPhoto,
        joinDate: newAgentJoinDate,
        annualTarget: Number(newAgentAnnualTarget) || 96000,
        annualBonusAmount: Number(newAgentAnnualBonus) || 2500,
        annualBonusTransferred: Boolean(newAgentAnnualTransferred),
      };

      if (editingAgent) {
        // Mode: Edit existing agent. An empty password box keeps the stored
        // password; a typed one is hashed by the server before it is stored.
        const typedPassword = passwordForUpdate(newAgentPassword);
        if (typedPassword) agentData.password = typedPassword;
        const result = await updateAgentDetailed(editingAgent.id, agentData);
        if (result && result.success) {
          alert(`Agent ${newAgentName} updated successfully!`);
        } else {
          alert(`❌ ${(result && result.error) || 'Failed to update agent.'}`);
          return;
        }
      } else {
        // Mode: Add new agent. The server generates the password and returns
        // it once, so the credentials can be handed over in this moment.
        const createdAgent = await addAgent(agentData);

        if (!createdAgent || createdAgent.error) {
          alert(`❌ ${(createdAgent && createdAgent.error) || 'Failed to add agent.'}`);
          return;
        }

        // Create promo code in database if provided
        if (cleanPromo) {
          await addPromoCode({
            code: cleanPromo,
            agentId: createdAgent.id,
            discountType: 'percentage',
            discountValue: Number(newAgentPromoDiscount) || 10,
            maxUses: 100,
            isActive: true,
            expiryDate: '2027-12-31',
            createdBy: 'admin'
          });
        }
        if (createdAgent.credentials) {
          setCopied(false);
          setCredentials(createdAgent.credentials);
        }
        // The welcome mail carries the code, the username and a one-time link, so
        // the admin needs to know whether it actually left.
        if (createdAgent.welcome) {
          if (createdAgent.welcome.sent) {
            alert(`Welcome mail sent to ${createdAgent.welcome.to}. The set-password link expires in 72 hours.`);
          } else {
            alert(`The partner was created, but the welcome mail did not go: ${createdAgent.welcome.error || 'unknown error'}. You can send it again from the partner's row.`);
          }
        }
      }

      setIsModalOpen(false);
      setEditingAgent(null);

      // Reset Form
      setNewAgentName('');
      setNewAgentEmail('');
      setNewAgentUsername('');
      setNewAgentPassword('');
      setNewAgentTier('bronze');
      setNewAgentPromo('');
      setNewAgentPromoDiscount(10);
      setParentAgentId('');
      setNewAgentPhone('');
      setNewAgentBank('');
      setNewAgentCountry('');
      setNewAgentPartnerId('');
      setNewAgentPhoto('');
      setNewAgentJoinDate(new Date().toISOString().split('T')[0]);

      // Reload data
      await loadData();
    } catch (err) {
      console.error('Error saving agent:', err);
      alert('❌ Failed to save agent data!');
    }
  };

  // The login route only accepts the canonical Arabic status values, so the
  // toggle writes those and nothing else. Writing 'Active' here used to lock
  // the agent out of its own portal.
  const handleToggleStatus = async (id) => {
    try {
      const allAgents = await getAgents();
      const agent = (allAgents || []).find(a => String(a.id) === String(id));
      if (agent) {
        const newStatus = nextAgentStatus(agent.status);
        const saved = await updateAgent(id, { status: newStatus });
        if (!saved) {
          alert('❌ Failed to update the agent status.');
          return;
        }
        alert(newStatus === AGENT_SUSPENDED ? 'Agent suspended.' : 'Agent activated.');
        await loadData();
      }
    } catch (err) {
      console.error('Error toggling agent status:', err);
      alert('An error occurred while updating agent status!');
    }
  };

  // New password for an existing agent: generated on the server, shown once.
  // The partner welcome mail: preview it, then send it. Sending again issues a
  // fresh one-time link and kills the previous one.
  const handlePreviewWelcome = async (agent) => {
    try {
      const res = await fetch('/api/agents/welcome', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'preview', id: agent.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.html) {
        alert(data.error || 'Could not build the preview.');
        return;
      }
      const win = window.open('', '_blank');
      if (!win) {
        alert('The browser blocked the preview window. Allow pop-ups and try again.');
        return;
      }
      win.document.write(`<title>${data.subject || 'Welcome'}</title>${data.html}`);
      win.document.close();
    } catch {
      alert('Connection failed.');
    }
  };

  const handleSendWelcome = async (agent) => {
    const to = String(agent.email || '').trim();
    if (!to) {
      alert('This partner has no email address. Add one first.');
      return;
    }
    if (!window.confirm(`Send the welcome mail to ${to}? Any previous link stops working.`)) return;
    try {
      const res = await fetch('/api/agents/welcome', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'send', id: agent.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        alert(`Welcome mail sent to ${data.to}. The link expires ${new Date(data.expiresAt).toLocaleString()}.`);
      } else {
        alert(`The mail did not go: ${data.error || 'unknown error'}`);
      }
    } catch {
      alert('Connection failed.');
    }
  };

  const handleResetPassword = async (agent) => {
    if (!confirm(`Issue a new password for ${agent.name}? The current password stops working immediately.`)) return;
    const res = await resetAgentPassword(agent.id);
    if (res && res.credentials) {
      setCopied(false);
      setCredentials(res.credentials);
      await loadData();
    } else {
      alert(`❌ ${(res && res.error) || 'Could not set a new password.'}`);
    }
  };

  const copyCredentials = async () => {
    if (!credentials) return;
    const text = `ORLUXUS agent portal\nLogin: https://www.orluxus.com${credentials.loginUrl}\nUsername: ${credentials.username}\nPassword: ${credentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch (err) {
      alert('Copy failed. Select the text and copy it manually.');
    }
  };

  // Filter Agents
  const filteredAgents = agents.filter(agent => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch = !q ||
                          (agent.name || '').toLowerCase().includes(q) ||
                          (agent.email || '').toLowerCase().includes(q) ||
                          (agent.username || '').toLowerCase().includes(q) ||
                          `ag-${agent.id}`.includes(q) ||
                          (Array.isArray(agent.promoCodes) && agent.promoCodes.some(code => String(code || '').toLowerCase().includes(q)));
    
    const matchesTier = tierFilter === 'All Tiers' || 
                        (tierFilter === 'Bronze' && agent.tier === 'bronze') ||
                        (tierFilter === 'Silver' && agent.tier === 'silver') ||
                        (tierFilter === 'Gold' && agent.tier === 'gold') ||
                        (tierFilter === 'Platinum' && agent.tier === 'platinum');

    const matchesStatus = statusFilter === 'All Statuses' || 
                          (statusFilter === 'Active' && agent.status === 'Active') ||
                          (statusFilter === 'Suspended' && agent.status === 'Suspended');

    return matchesSearch && matchesTier && matchesStatus;
  });

  // Recursive Tree Render Component
  const TreeNode = ({ agent, allAgents, level = 0 }) => {
    const children = allAgents.filter(a => a.parentId === agent.id || a.parentId === agent.id.toString());
    const [isExpanded, setIsExpanded] = useState(true);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '0 1rem', position: 'relative' }}>
        {/* Card of the Agent */}
        <div style={{
          background: 'var(--bg-secondary)',
          border: `2px solid ${agent.tier === 'platinum' ? 'var(--emerald-500)' : agent.tier === 'gold' ? 'var(--gold-400)' : agent.tier === 'silver' ? 'var(--ocean-400)' : 'var(--text-tertiary)'}`,
          borderRadius: '12px',
          padding: '1rem',
          minWidth: '220px',
          boxShadow: 'var(--shadow-md)',
          textAlign: 'center',
          zIndex: 10,
          position: 'relative',
          transition: 'all var(--transition-base)',
        }} className={styles.treeNodeCard}>
          <div style={{
            position: 'absolute',
            top: '-12px',
            left: '50%',
            transform: 'translateX(-50%)',
            fontSize: 'var(--font-size-xs)',
            background: 'var(--bg-primary)',
            padding: '2px 8px',
            borderRadius: '999px',
            border: '1px solid var(--border-medium)',
            fontWeight: 'bold',
            color: 'var(--gold-600)'
          }}>
            AG-{agent.id}
          </div>
          
          <h4 style={{ margin: '8px 0 2px 0', fontSize: '1rem', color: 'var(--text-primary)', fontWeight: 'bold' }}>{agent.name}</h4>
          <p style={{ margin: '0 0 6px 0', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>@{agent.username}</p>
          
          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '8px' }}>
            <span className={`badge badge-${agent.tier === 'gold' ? 'gold' : agent.tier === 'silver' ? 'ocean' : agent.tier === 'platinum' ? 'emerald' : 'coral'}`} style={{ fontSize: '10px' }}>
              {agent.tier.toUpperCase()}
            </span>
            <span className={`badge badge-${agent.status === 'Active' ? 'emerald' : 'coral'}`} style={{ fontSize: '10px' }}>
              {agent.status}
            </span>
          </div>

          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '6px', fontSize: '11px', display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
            <span>Sales: <strong>€{agent.sales.toLocaleString()}</strong></span>
          </div>

          <button 
            type="button" 
            className="btn btn-secondary" 
            style={{ marginTop: '8px', padding: '4px 12px', fontSize: '11px', width: '100%', cursor: 'pointer' }}
            onClick={() => {
              setSelectedAgentDetails(agent);
              setShowDetailsModal(true);
            }}
          >
            Details
          </button>

          {children.length > 0 && (
            <button 
              onClick={() => setIsExpanded(!isExpanded)}
              style={{
                background: 'var(--bg-tertiary)',
                border: '1px solid var(--border-medium)',
                borderRadius: '50%',
                width: '24px',
                height: '24px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                position: 'absolute',
                bottom: '-12px',
                left: '50%',
                transform: 'translateX(-50%)',
                fontSize: '10px',
                cursor: 'pointer',
                color: 'var(--text-primary)',
                zIndex: 20
              }}
            >
              {isExpanded ? '▼' : '▲'}
            </button>
          )}
        </div>

        {/* Render child tree nodes recursively */}
        {children.length > 0 && isExpanded && (
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            position: 'relative',
            marginTop: '2.5rem',
            paddingTop: '1.5rem',
            borderTop: '2px dashed var(--border-medium)',
          }}>
            {/* Connecting lines helper */}
            <div style={{
              position: 'absolute',
              top: '-1.5rem',
              left: '50%',
              width: '2px',
              height: '1.5rem',
              background: 'var(--border-medium)',
            }}></div>
            
            {children.map(child => (
              <TreeNode key={child.id} agent={child} allAgents={allAgents} level={level + 1} />
            ))}
          </div>
        )}
      </div>
    );
  };

  // Find root agents (agents with no parent)
  const rootAgents = agents.filter(a => !a.parentId);

  return (
    <div className={styles.agentsPage}>
      <div className={styles.header}>
        <div>
          <h2>Agents &amp; Marketing Network Management</h2>
          <p className={styles.subtitle}>Manage agent accounts, tiers, passwords, and the marketing network hierarchy.</p>
        </div>
        <div className={styles.headerActions}>
          <div className={styles.viewToggle}>
            <button 
              className={`${styles.toggleBtn} ${viewMode === 'table' ? styles.active : ''}`}
              onClick={() => setViewMode('table')}
            >
              Agents Table
            </button>
            <button 
              className={`${styles.toggleBtn} ${viewMode === 'tree' ? styles.active : ''}`}
              onClick={() => setViewMode('tree')}
            >
              Network Tree
            </button>
          </div>
          <button className="btn btn-primary" onClick={() => {
            setNewAgentName('');
            setNewAgentEmail('');
            setNewAgentUsername('');
            setNewAgentPassword('');
            setNewAgentTier('bronze');
            setNewAgentPromo('');
            setParentAgentId('');
            setNewAgentPhone('');
            setNewAgentBank('');
            setNewAgentCountry('');
            setNewAgentPartnerId('');
            setNewAgentPhoto('');
            setNewAgentJoinDate(new Date().toISOString().split('T')[0]);
            setIsModalOpen(true);
          }}>
            <span>+</span> Add New Direct Agent
          </button>
        </div>
      </div>

      <div className={`${styles.filterCard} glass-card`}>
        <div className={styles.searchBox}>
          <span className={styles.searchIcon}>◎</span>
          <input 
            type="text" 
            placeholder="Search by name, username, email, or code..." 
            className={styles.searchInput}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingRight: '40px', paddingLeft: '16px' }}
          />
        </div>
        <div className={styles.filters}>
          <select className={styles.select} value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
            <option>All Tiers</option>
            <option>Bronze</option>
            <option>Silver</option>
            <option>Gold</option>
            <option>Platinum</option>
          </select>
          <select className={styles.select} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option>All Statuses</option>
            <option>Active</option>
            <option>Suspended</option>
          </select>
        </div>
      </div>

      {viewMode === 'table' ? (
        <div className={`${styles.tableCard} glass-card animate-fade-in-up`}>
          <div className={styles.tableResponsive}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Agent Name / Account</th>
                  <th>Username</th>
                  <th>Password</th>
                  <th>Sponsoring Agent</th>
                  <th>Tier</th>
                  <th>Promo Codes</th>
                  <th>Total Sales</th>
                  <th>Sub-Agents</th>
                  <th>Join Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAgents.map(agent => {
                  const parent = agents.find(p => p.id === agent.parentId || p.id === parseInt(agent.parentId, 10));
                  return (
                    <tr key={agent.id}>
                      <td><span className={styles.mono}>AG-{agent.id}</span></td>
                      <td>
                        <div className={styles.agentNameCell}>
                          <div className={styles.agentAvatar}>{agent.name.charAt(0)}</div>
                          <div>
                            <div className={styles.agentName}>{agent.name}</div>
                            <div className={styles.agentEmail}>{agent.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className={styles.mono}>@{agent.username}</td>
                      <td className={styles.mono} style={{ color: 'var(--text-tertiary)' }}>{agent.password}</td>
                      <td>
                        {parent ? (
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {parent.name} <strong style={{ color: 'var(--gold-600)', fontSize: '10px' }}>(AG-{parent.id})</strong>
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>Direct — General Manager</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge badge-${agent.tier === 'gold' ? 'gold' : agent.tier === 'silver' ? 'ocean' : agent.tier === 'platinum' ? 'emerald' : 'coral'}`}>
                          {agent.tier === 'gold' ? 'GOLD' : agent.tier === 'silver' ? 'SILVER' : agent.tier === 'platinum' ? 'PLATINUM' : 'BRONZE'}
                        </span>
                      </td>
                      <td>
                        {agent.promoCodes && agent.promoCodes.length > 0 ? (
                          agent.promoCodes.map((code, idx) => (
                            <span key={idx} style={{ background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.3)', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: 'bold', color: 'var(--gold-500)', margin: '2px', display: 'inline-block' }}>
                              {code}
                            </span>
                          ))
                        ) : (
                          <span style={{ color: 'var(--text-tertiary)', fontSize: '11px' }}>No Code</span>
                        )}
                      </td>
                      <td className={styles.monoBold}>€{agent.sales.toLocaleString()}</td>
                      <td>{agent.subAgents}</td>
                      <td>{agent.joinDate}</td>
                      <td>
                        <span className={`badge badge-${isAgentActive(agent.status) ? 'emerald' : 'coral'}`}>
                          {isAgentActive(agent.status) ? 'Active' : isAgentSuspended(agent.status) ? 'Suspended' : agent.status}
                        </span>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-tertiary)', marginTop: '4px', whiteSpace: 'nowrap' }}>
                          {agent.lastLoginAt ? `Signed in ${String(agent.lastLoginAt).slice(0, 10)}` : 'Not signed in yet'}
                        </div>
                      </td>
                      <td>
                        <div className={styles.actionsCell} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', minWidth: '240px' }}>
                          <button 
                            className={styles.actionBtn} 
                            onClick={() => handleToggleStatus(agent.id)}
                            title={isAgentActive(agent.status) ? 'Suspend Account' : 'Activate Account'}
                            style={{ padding: '5px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap', margin: 0 }}
                          >
                            {isAgentActive(agent.status) ? '🔒 Suspend' : '🔓 Activate'}
                          </button>
                          <button 
                            className={styles.actionBtn} 
                            onClick={async () => {
                              await updateAgent(agent.id, { annualBonusTransferred: !agent.annualBonusTransferred });
                              await loadData();
                            }}
                            title="Toggle Annual Year-End Bonus Transfer Status"
                            style={{ padding: '5px 10px', fontSize: '0.76rem', whiteSpace: 'nowrap', margin: 0, color: agent.annualBonusTransferred ? '#10b981' : '#f59e0b', borderColor: agent.annualBonusTransferred ? 'rgba(16,185,129,0.4)' : 'rgba(245,158,11,0.4)' }}
                          >
                            {agent.annualBonusTransferred ? '✅ Bonus Paid' : '⏳ Bonus Pending'}
                          </button>
                          <button 
                            className={styles.actionBtn} 
                            onClick={() => handleEditAgentClick(agent)}
                            title="Edit Agent Data"
                            style={{ padding: '5px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap', margin: 0, color: 'var(--gold-400)', borderColor: 'rgba(251,191,36,0.3)' }}
                          >
                            ✏️ Edit
                          </button>
                          <button
                            className={styles.actionBtn}
                            onClick={() => handlePreviewWelcome(agent)}
                            title="Preview the welcome mail"
                            style={{ padding: '5px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap', margin: 0, color: 'var(--text-secondary)' }}
                          >
                            👁️ Welcome
                          </button>
                          <button
                            className={styles.actionBtn}
                            onClick={() => handleSendWelcome(agent)}
                            title="Send the welcome mail with a fresh one-time link"
                            style={{ padding: '5px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap', margin: 0, color: 'var(--gold-400)', borderColor: 'rgba(251,191,36,0.3)' }}
                          >
                            ✉️ Send
                          </button>
                          <button 
                            className={styles.actionBtn} 
                            onClick={() => handleResetPassword(agent)}
                            title="Issue a new password for this agent"
                            style={{ padding: '5px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap', margin: 0, color: 'var(--text-secondary)' }}
                          >
                            🔑 New Password
                          </button>
                          <button 
                            className={styles.actionBtn} 
                            onClick={() => handleDeleteAgent(agent.id)}
                            title="Delete Agent"
                            style={{ padding: '5px 10px', fontSize: '0.78rem', whiteSpace: 'nowrap', margin: 0, color: 'var(--coral-500)', borderColor: 'rgba(244,63,94,0.3)' }}
                          >
                            🗑️ Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredAgents.length === 0 && (
                  <tr>
                    <td colSpan="12" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-tertiary)' }}>
                    No agents match the search criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="glass-card animate-fade-in-up" style={{ padding: '3rem 2rem', overflowX: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', minHeight: '500px' }}>
          <div style={{ display: 'flex', gap: '2rem', justifyContent: 'center', minWidth: 'max-content', paddingBottom: '2rem' }}>
            {rootAgents.map(rootAgent => (
              <TreeNode key={rootAgent.id} agent={rootAgent} allAgents={agents} />
            ))}
            {rootAgents.length === 0 && <div style={{ color: 'var(--text-tertiary)' }}>No network agents to display as a tree.</div>}
          </div>
        </div>
      )}

      {/* Add Agent Modal Dialog */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 999999,
          textAlign: 'left'
        }}>
          <div className="glass-card" style={{
            width: '100%',
            maxWidth: '540px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-accent)',
            boxShadow: 'var(--shadow-xl)',
            padding: '2.5rem',
            maxHeight: '85vh',
            overflowY: 'auto',
            margin: '1rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.8rem' }}>
              <button onClick={() => { setIsModalOpen(false); setEditingAgent(null); }} style={{ fontSize: '1.5rem', color: 'var(--text-secondary)', cursor: 'pointer', background: 'none', border: 'none' }}>×</button>
              <h3 style={{ fontSize: '1.4rem', fontWeight: '800', color: 'var(--text-primary)', margin: 0 }}>
                {editingAgent ? '✏️ Edit Certified Agent Data' : '➕ Add New Certified Agent'}
              </h3>
            </div>

            <form onSubmit={handleAddAgent} style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Full Agent Name *</label>
                <input 
                  type="text" 
                  value={newAgentName}
                  onChange={(e) => setNewAgentName(e.target.value)}
                  placeholder="e.g. John Smith"
                  required
                  style={{
                    padding: '0.8rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Agent Email Address *</label>
                <input 
                  type="email" 
                  value={newAgentEmail}
                  onChange={(e) => setNewAgentEmail(e.target.value)}
                  placeholder="example@orluxus.com"
                  required
                  style={{
                    padding: '0.8rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    textAlign: 'left'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Username *</label>
                  <input 
                    type="text" 
                    value={newAgentUsername}
                    onChange={(e) => setNewAgentUsername(e.target.value)}
                    placeholder="ahmed_agent"
                    required
                    style={{
                      padding: '0.8rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-medium)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      outline: 'none',
                      textAlign: 'left'
                    }}
                  />
                </div>

                {editingAgent ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>New Password (optional)</label>
                    <input 
                      type="password" 
                      value={newAgentPassword}
                      onChange={(e) => setNewAgentPassword(e.target.value)}
                      placeholder="Leave blank to keep the current password"
                      autoComplete="new-password"
                      style={{
                        padding: '0.8rem 1rem',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-medium)',
                        background: 'var(--bg-primary)',
                        color: 'var(--text-primary)',
                        outline: 'none'
                      }}
                    />
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', lineHeight: 1.4 }}>
                      Empty keeps the password the agent already has. A typed one replaces it and is shown to you once.
                    </span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Password</label>
                    <div style={{ padding: '0.7rem 0.9rem', borderRadius: 'var(--radius-md)', border: '1px dashed var(--border-medium)', background: 'rgba(16,185,129,0.07)', fontSize: '0.76rem', color: 'var(--text-primary)', lineHeight: 1.5 }}>
                      Generated for you and shown once after you save. The agent signs in at <strong>/agent/login</strong> with this <strong>username</strong>, not the email.
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Agency Tier</label>
                  <select 
                    value={newAgentTier}
                    onChange={(e) => setNewAgentTier(e.target.value)}
                    style={{
                      padding: '0.8rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-medium)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  >
                    <option value="bronze">Bronze (BRONZE)</option>
                    <option value="silver">Silver (SILVER)</option>
                    <option value="gold">Gold (GOLD)</option>
                    <option value="platinum">Platinum (PLATINUM)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Sponsoring Agent (Parent)</label>
                  <select 
                    value={parentAgentId}
                    onChange={(e) => setParentAgentId(e.target.value)}
                    style={{
                      padding: '0.8rem 1rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-medium)',
                      background: 'var(--bg-primary)',
                      color: 'var(--text-primary)',
                      outline: 'none'
                    }}
                  >
                    <option value="">Direct — General Manager</option>
                    {agents.map(a => (
                      <option key={a.id} value={a.id}>{a.name} (AG-{a.id})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Annual Sales Target & Year-End Bonus */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', padding: '0.85rem', background: 'rgba(16,185,129,0.06)', borderRadius: '8px', border: '1px solid rgba(16,185,129,0.25)' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: '#10b981' }}>🎯 Annual Sales Target (€)</label>
                  <input
                    type="number"
                    value={newAgentAnnualTarget}
                    onChange={(e) => setNewAgentAnnualTarget(e.target.value)}
                    placeholder="96000"
                    min="0"
                    style={{ padding: '0.7rem 0.9rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: '#fbbf24' }}>🏆 Annual Year-End Bonus (€)</label>
                  <input
                    type="number"
                    value={newAgentAnnualBonus}
                    onChange={(e) => setNewAgentAnnualBonus(e.target.value)}
                    placeholder="2500"
                    min="0"
                    style={{ padding: '0.7rem 0.9rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none' }}
                  />
                </div>
                <label style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', color: 'var(--text-primary)', fontWeight: '600' }}>
                  <input
                    type="checkbox"
                    checked={newAgentAnnualTransferred}
                    onChange={(e) => setNewAgentAnnualTransferred(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: '#10b981' }}
                  />
                  <span>✅ Mark Annual Year-End Bonus as Transferred to Partner</span>
                </label>
              </div>

              {/* Profile Photo */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Profile Photo</label>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => {
                          setNewAgentPhoto(event.target.result);
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                    style={{ flex: 1, padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none', textAlign: 'left' }}
                  />
                  {newAgentPhoto && (
                    <img 
                      src={newAgentPhoto} 
                      alt="Preview" 
                      style={{ width: '50px', height: '50px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--gold-400)' }}
                    />
                  )}
                </div>
              </div>

              {/* Partner ID */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Partner ID (optional)</label>
                  <input
                    type="text"
                    value={newAgentPartnerId}
                    onChange={(e) => setNewAgentPartnerId(e.target.value)}
                    placeholder="PRT-001"
                    style={{ padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none', textAlign: 'left', fontFamily: 'var(--font-en)' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Phone Number</label>
                  <input
                    type="tel"
                    value={newAgentPhone}
                    onChange={(e) => setNewAgentPhone(e.target.value)}
                    placeholder="+20100000000"
                    style={{ padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none', textAlign: 'left' }}
                  />
                </div>
              </div>

              {/* Bank Account */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Bank Account Number</label>
                <input
                  type="text"
                  value={newAgentBank}
                  onChange={(e) => setNewAgentBank(e.target.value)}
                  placeholder="IBAN or account number"
                  style={{ padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none', textAlign: 'left', fontFamily: 'var(--font-en)', letterSpacing: '0.5px' }}
                />
              </div>

              {/* Country / City */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Country / City</label>
                <input
                  type="text"
                  value={newAgentCountry}
                  onChange={(e) => setNewAgentCountry(e.target.value)}
                  placeholder="e.g. Egypt - Sharm El Sheikh"
                  style={{ padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none' }}
                />
              </div>

              {/* Date Joined */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Date Joined</label>
                <input
                  type="date"
                  value={newAgentJoinDate}
                  onChange={(e) => setNewAgentJoinDate(e.target.value)}
                  style={{ padding: '0.8rem 1rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-medium)', background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none', fontFamily: 'var(--font-en)' }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Initial Promo Code for Agent (optional)</label>
                <input 
                  type="text" 
                  value={newAgentPromo}
                  onChange={(e) => setNewAgentPromo(e.target.value)}
                  placeholder="e.g. JOHN10"
                  style={{
                    padding: '0.8rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    textAlign: 'center',
                    fontWeight: 'bold',
                    textTransform: 'uppercase'
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <label style={{ fontSize: 'var(--font-size-sm)', fontWeight: 'bold', color: 'var(--text-secondary)' }}>Promo Code Discount Rate (%) <span style={{ color: 'var(--gold-400)' }}>*</span></label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={newAgentPromoDiscount}
                  onChange={(e) => setNewAgentPromoDiscount(e.target.value)}
                  placeholder="e.g. 10"
                  style={{
                    padding: '0.8rem 1rem',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-medium)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    outline: 'none',
                    textAlign: 'center',
                    fontWeight: 'bold',
                  }}
                />
                <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>This % will be applied as discount when customer uses the agent\'s promo code.</span>
              </div>

              <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1, padding: '0.8rem' }}>
                  {editingAgent ? '💾 Save Changes' : 'Add Agent'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => { setIsModalOpen(false); setEditingAgent(null); }} style={{ flex: 1, padding: '0.8rem' }}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Agent Details Modal */}
      {showDetailsModal && selectedAgentDetails && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(8px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 999999, textAlign: 'left'
        }}>
          <div className="glass-card" style={{
            width: '100%', maxWidth: '500px', background: 'var(--bg-secondary)',
            border: '1px solid var(--border-accent)', boxShadow: 'var(--shadow-xl)', padding: '2rem',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.8rem' }}>
              <button onClick={() => setShowDetailsModal(false)} style={{ fontSize: '1.5rem', color: 'var(--text-secondary)', cursor: 'pointer', background: 'none', border: 'none' }}>×</button>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 'bold', color: 'var(--text-primary)', margin: 0 }}>Agent Details</h3>
            </div>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
              {selectedAgentDetails.photo && (
                <div style={{ textAlign: 'center', marginBottom: '1rem' }}>
                  <img src={selectedAgentDetails.photo} alt="Profile" style={{ width: '100px', height: '100px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--gold-400)' }} />
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Name:</span>
                <span>{selectedAgentDetails.name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Partner ID:</span>
                <span style={{ fontFamily: 'var(--font-en)' }}>{selectedAgentDetails.partnerId || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Email:</span>
                <span style={{ fontFamily: 'var(--font-en)' }}>{selectedAgentDetails.email}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Phone Number:</span>
                <span style={{ fontFamily: 'var(--font-en)' }}>{selectedAgentDetails.phone || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Bank Account Number:</span>
                <span style={{ fontFamily: 'var(--font-en)' }}>{selectedAgentDetails.bankAccount || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Country / City:</span>
                <span>{selectedAgentDetails.country || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Join Date:</span>
                <span style={{ fontFamily: 'var(--font-en)' }}>{selectedAgentDetails.joinDate || 'N/A'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Tier:</span>
                <span>{selectedAgentDetails.tier.toUpperCase()}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 'bold' }}>Total Sales:</span>
                <span style={{ fontFamily: 'var(--font-en)', color: 'var(--gold-500)', fontWeight: 'bold' }}>€{selectedAgentDetails.sales?.toLocaleString() || 0}</span>
              </div>
            </div>

            <div style={{ marginTop: '2rem', textAlign: 'center' }}>
              <button className="btn btn-primary" onClick={() => setShowDetailsModal(false)} style={{ padding: '0.8rem 2rem' }}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Credentials are shown exactly once: only a hash is stored. */}
      {credentials && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 2000,
          display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem'
        }}>
          <div className="glass-card" style={{
            width: '100%', maxWidth: '520px', padding: '2rem', background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-lg)', border: '1px solid var(--border-strong)'
          }}>
            <h3 style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--text-primary)', marginTop: 0, marginBottom: '0.5rem' }}>
              🔑 Agent credentials
            </h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: 0 }}>
              {credentials.agentName || 'This agent'} can sign in now. Send these details to the agent.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', margin: '1.2rem 0' }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: '2px' }}>Login page</div>
                <div style={{ fontFamily: 'var(--font-en)', fontSize: '0.95rem', color: 'var(--text-primary)' }}>https://www.orluxus.com{credentials.loginUrl}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: '2px' }}>Username</div>
                <div style={{ fontFamily: 'var(--font-en)', fontSize: '1.15rem', fontWeight: 'bold', color: 'var(--text-primary)', userSelect: 'all' }}>{credentials.username}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', marginBottom: '2px' }}>Password</div>
                <div style={{ fontFamily: 'var(--font-en)', fontSize: '1.35rem', fontWeight: 'bold', letterSpacing: '1px', color: 'var(--gold-500)', userSelect: 'all' }}>{credentials.password}</div>
              </div>
            </div>
            <div style={{ padding: '0.7rem 0.9rem', borderRadius: '8px', background: 'rgba(244,63,94,0.08)', border: '1px solid rgba(244,63,94,0.3)', fontSize: '0.78rem', color: 'var(--text-primary)', lineHeight: 1.5, marginBottom: '1rem' }}>
              This password is shown once. Only a hash is stored, so it cannot be shown again. Copy it now; if it is lost, issue a new password from the agent row.
            </div>
            <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={copyCredentials} style={{ padding: '0.7rem 1.2rem' }}>
                {copied ? '✅ Copied' : '📋 Copy'}
              </button>
              <button className="btn btn-primary" onClick={() => { setCredentials(null); setCopied(false); }} style={{ padding: '0.7rem 1.6rem' }}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
