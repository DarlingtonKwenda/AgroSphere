import { useState } from 'react';
import { db } from '../db';
import { makeUuid } from '../utils';
import FarmerCodeField from '../components/FarmerCodeField';

const QUESTIONS_PER_PAGE = 5;

export default function SurveyScreen({ agent, farmers, surveyTemplates, onSaved }) {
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
      alert('Please go back to Page 1 and select a Farmer and an HQ Survey.');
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
    } finally {
      setSaving(false);
    }
  };

  if (savedSurvey) {
    return (
      <div>
        <h2 className="page-title">HQ Field Survey</h2>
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
      <h2 className="page-title">HQ Field Survey</h2>

      {safePage === 0 && (
        <>
          <FarmerCodeField farmers={farmers} city={agent.city} value={farmerCode} onChange={setFarmerCode} />
          <div className="form-group">
            <label>Select Survey (Set by HQ)</label>
            <select
              className="form-select"
              value={selectedTitle}
              onChange={(e) => {
                setSelectedTitle(e.target.value);
                setAnswers({});
                setPage(0);
              }}
            >
              <option value="">-- Select HQ Survey --</option>
              {surveyTemplates.map((st) => (
                <option key={st.id} value={st.title}>{st.title}</option>
              ))}
            </select>
          </div>
        </>
      )}

      {questions.length === 0 ? (
        <p style={{ fontSize: 13, color: '#6b7280', marginBottom: 12 }}>
          No questions found. Create or upload a survey in HQ Setup Console.
        </p>
      ) : (
        <>
          {totalPages > 1 && (
            <div
              style={{
                background: '#eef7f1',
                border: '1px solid #a7f3d0',
                borderRadius: 12,
                padding: '10px 12px',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#14452b' }}>
                  Page {safePage + 1} of {totalPages} • {answeredCount}/{questions.length} answered
                </span>
                <select
                  value={safePage}
                  onChange={(e) => goToPage(Number(e.target.value))}
                  style={{
                    fontSize: 12,
                    padding: '3px 6px',
                    borderRadius: 6,
                    border: '1px solid #a7f3d0',
                    background: 'white',
                    fontWeight: 600,
                    color: '#14452b',
                  }}
                >
                  {Array.from({ length: totalPages }).map((_, i) => (
                    <option key={i} value={i}>
                      Jump: Page {i + 1} (Q{i * QUESTIONS_PER_PAGE + 1}–{Math.min((i + 1) * QUESTIONS_PER_PAGE, questions.length)})
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ height: 7, background: '#d1fae5', borderRadius: 999, overflow: 'hidden' }}>
                <div style={{ width: `${progressPct}%`, height: '100%', background: '#245c3c', transition: 'width 0.25s' }} />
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
                  <select
                    className="form-select"
                    value={answers[qObj.label] || ''}
                    onChange={(e) => setAnswers({ ...answers, [qObj.label]: e.target.value })}
                  >
                    <option value="">-- Select Answer --</option>
                    {opts.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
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
              borderRadius: 12,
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