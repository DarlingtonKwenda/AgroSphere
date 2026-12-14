import { useEffect, useState } from 'react';
import { db } from '../db';
import { makeUuid } from '../utils';
import FarmerCodeField from '../components/FarmerCodeField';
import MobilePager, { pageOf } from '../components/MobilePager';

const QUESTIONS_PER_PAGE = 5;

export default function SurveyScreen({ agent, farmers, surveyTemplates = [], onSaved, openHistory = false }) {
  const parseQuestions = (raw) => {
    try {
      const arr = typeof raw === 'string' ? JSON.parse(raw) : raw || [];
      return arr.map((q) => (typeof q === 'string' ? { label: q, options: [] } : q));
    } catch {
      return [];
    }
  };

  const [farmerCode, setFarmerCode] = useState('');
  const [selectedTitle, setSelectedTitle] = useState(surveyTemplates[0]?.title || '');
  const [answers, setAnswers] = useState({});
  const [pestPressure, setPestPressure] = useState('None');
  const [notes, setNotes] = useState('');
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedSurvey, setSavedSurvey] = useState(null);
  const [viewMode, setViewMode] = useState(openHistory ? 'history' : 'form');
  const [historyList, setHistoryList] = useState([]);
  const [histPage, setHistPage] = useState(1);

  const loadHistory = async () => {
    const rows = await db.surveys.where('city').equals(agent.city).toArray();
    rows.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    setHistoryList(rows);
  };

  useEffect(() => {
    loadHistory();
  }, [agent.city, viewMode]);

  useEffect(() => {
    if (selectedTitle && surveyTemplates.some((item) => item.title === selectedTitle)) return;
    if (!selectedTitle && surveyTemplates.length === 1) {
      setSelectedTitle(surveyTemplates[0].title);
    }
  }, [surveyTemplates, selectedTitle]);

  const activeTemplate = surveyTemplates.find((t) => t.title === selectedTitle);
  const questions = activeTemplate ? parseQuestions(activeTemplate.questions) : [];

  const totalPages = Math.max(1, Math.ceil(questions.length / QUESTIONS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const startIdx = safePage * QUESTIONS_PER_PAGE;
  const pageQuestions = questions.slice(startIdx, startIdx + QUESTIONS_PER_PAGE);
  const isLastPage = safePage === totalPages - 1;

  const answeredCount = questions.filter((q) => (answers[q.label] || '').trim() !== '').length;
  const progressPct = questions.length > 0 ? Math.round(((safePage + 1) / totalPages) * 100) : 0;

  const goToPage = (nextPage) => {
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFinish = async () => {
    if (saving) return;
    if (!farmerCode || !selectedTitle) {
      alert('Choose the farmer and the survey first.');
      return;
    }

    setSaving(true);
    try {
      const firstLabel = questions[0]?.label;
      await db.surveys.add({
        client_uuid: makeUuid(),
        farmer_code: farmerCode,
        city: agent.city,
        survey_title: selectedTitle,
        growth_stage: (firstLabel && answers[firstLabel]) || 'Assessed',
        pest_pressure: pestPressure,
        answers,
        general_notes: notes,
        syncStatus: 'pending',
      });

      setSavedSurvey({
        title: selectedTitle,
        farmerCode,
        answered: answeredCount,
        total: questions.length,
      });

      setAnswers({});
      setNotes('');
      setPestPressure('None');
      setPage(0);
      await onSaved(`Survey "${selectedTitle}" saved!`);
      await loadHistory();
    } finally {
      setSaving(false);
    }
  };

  if (viewMode === 'history') {
    const pageRows = pageOf(historyList, histPage);
    return (
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <h2 className="page-title" style={{ margin: 0 }}>Survey records</h2>
          <button type="button" className="btn-primary" style={{ width: 'auto', margin: 0, padding: '8px 12px' }} onClick={() => setViewMode('form')}>
            + New survey
          </button>
        </div>
        {historyList.length === 0 && <p>No surveys saved here yet.</p>}
        {pageRows.map((row) => (
          <div key={row.client_uuid} style={{ background: '#fff', border: '2px solid #14110e', padding: '10px 12px', marginBottom: 8 }}>
            <strong>{row.survey_title}</strong>
            <div style={{ fontSize: 13 }}>{row.farmer_code} · {row.pest_pressure || 'Pest not noted'}</div>
            <div style={{ fontSize: 13, color: '#3e4216' }}>{row.syncStatus === 'synced' ? 'Sent to the office' : 'Waiting to sync'}</div>
          </div>
        ))}
        <MobilePager page={histPage} total={historyList.length} onChange={setHistPage} />
      </div>
    );
  }

  if (savedSurvey) {
    return (
      <div>
        <h2 className="page-title">Survey</h2>
        <div className="success-card">
          <h3>✅ Survey Completed!</h3>
          <p style={{ color: '#374151', fontSize: 15, marginBottom: 8 }}>
            <strong>{savedSurvey.title}</strong>
          </p>
          <div className="success-code">{savedSurvey.farmerCode}</div>
          <p style={{ color: '#4b5563', fontSize: 13, marginBottom: 18 }}>
            {savedSurvey.answered} of {savedSurvey.total} questions answered and saved.
          </p>
          <button
            type="button"
            className="btn-primary"
            onClick={() => setSavedSurvey(null)}
          >
            Start Another Survey
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 className="page-title">Survey</h2>

      {safePage === 0 && (
        <>
          <FarmerCodeField farmers={farmers} city={agent.city} value={farmerCode} onChange={setFarmerCode} />
          <div className="form-group">
            <label>Survey</label>
            <select
              className="form-select"
              value={selectedTitle}
              onChange={(e) => {
                setSelectedTitle(e.target.value);
                setAnswers({});
                setPage(0);
              }}
            >
              <option value="">Choose a survey</option>
              {surveyTemplates.map((st) => (
                <option key={st.id} value={st.title}>{st.title}</option>
              ))}
            </select>
          </div>
        </>
      )}

      {questions.length === 0 ? (
        <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 12 }}>
          No questions yet. Add a survey under Surveys in the office menu.
        </p>
      ) : (
        <>
          {totalPages > 1 && (
            <div
              style={{
                background: '#f7f8f2',
                border: '1px solid #b06820',
                borderRadius: 0,
                padding: '10px 12px',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#14110e' }}>
                  Page {safePage + 1} of {totalPages} • {answeredCount}/{questions.length} answered
                </span>
                <select
                  value={safePage}
                  onChange={(e) => goToPage(Number(e.target.value))}
                  style={{
                    fontSize: 12,
                    padding: '3px 6px',
                    borderRadius: 6,
                    border: '1px solid #b06820',
                    background: 'white',
                    fontWeight: 600,
                    color: '#14110e',
                  }}
                >
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <option key={i} value={i}>
                      Jump: Page {i + 1} (Q{i * QUESTIONS_PER_PAGE + 1}–{Math.min((i + 1) * QUESTIONS_PER_PAGE, questions.length)})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ height: 7, background: '#e8ead4', borderRadius: 0, overflow: 'hidden' }}>
                <div style={{ width: `${progressPct}%`, height: '100%', background: '#6e7330', transition: 'width 0.25s' }} />
              </div>
            </div>
          )}

          {pageQuestions.map((qObj, idx) => {
            const globalNum = startIdx + idx + 1;
            const opts = Array.isArray(qObj.options) ? qObj.options : [];
            return (
              <div className="form-group" key={`${globalNum}-${qObj.label}`}>
                <label>{globalNum}. {qObj.label}</label>
                {opts.length > 0 ? (
                  <div className="choice-pills">
                    {opts.map((opt) => (
                      <button
                        type="button"
                        key={opt}
                        className={`pill-option ${answers[qObj.label] === opt ? 'active' : ''}`}
                        onClick={() => setAnswers({ ...answers, [qObj.label]: opt })}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : (
                  <input
                    className="form-input"
                    placeholder="Enter answer"
                    value={answers[qObj.label] || ''}
                    onChange={(e) => setAnswers({ ...answers, [qObj.label]: e.target.value })}
                  />
                )}
              </div>
            );
          })}
        </>
      )}

      {isLastPage && (
        <>
          <div className="form-group">
            <label>Observed Pest Pressure</label>
            <div className="pill-group">
              {['None', 'Low', 'High'].map((p) => (
                <button
                  type="button"
                  key={p}
                  className={`pill-option ${pestPressure === p ? 'active' : ''}`}
                  onClick={() => setPestPressure(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <label>General Notes</label>
            <textarea className="form-textarea" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </>
      )}

      <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
        {safePage > 0 && (
          <button
            key="prev-btn"
            type="button"
            onClick={() => goToPage(safePage - 1)}
            style={{
              flex: 1,
              padding: 14,
              borderRadius: 0,
              border: '1px solid #d1d5db',
              background: '#ffffff',
              color: '#374151',
              fontSize: 15,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            ← Previous
          </button>
        )}

        {!isLastPage ? (
          <button
            key="next-btn"
            type="button"
            className="btn-primary"
            style={{ flex: 1, marginTop: 0 }}
            onClick={() => goToPage(safePage + 1)}
          >
            Next Page ({safePage + 2}/{totalPages}) →
          </button>
        ) : (
          <button
            key="finish-btn"
            type="button"
            className="btn-brown"
            style={{ flex: 1 }}
            disabled={saving}
            onClick={handleFinish}
          >
            {saving ? 'Saving...' : 'Finish Survey'}
          </button>
        )}
      </div>
    </div>
  );
}