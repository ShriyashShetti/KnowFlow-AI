
import { useState } from 'react'
import './style.css'

const API = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'

function App() {
  const [file, setFile] = useState(null)
  const [result, setResult] = useState(null)
  const [documentId, setDocumentId] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [activeTool, setActiveTool] = useState('chat')
  const [question, setQuestion] = useState('')
  const [chatResult, setChatResult] = useState(null)
  const [summary, setSummary] = useState('')
  const [quiz, setQuiz] = useState('')

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a PDF first.')
      return
    }

    setLoading(true)
    setError('')
    setResult(null)
    setDocumentId('')
    setChatResult(null)
    setSummary('')
    setQuiz('')

    const formData = new FormData()
    formData.append('file', file)

    try {
      const response = await fetch(`${API}/upload-pdf`, {
        method: 'POST',
        body: formData,
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'PDF upload failed.')
      }

      setResult(data)
      setDocumentId(data.document_id)
    } catch (err) {
      setError(err.message || 'Unable to connect to backend.')
    } finally {
      setLoading(false)
    }
  }

  const handleChat = async (event) => {
    event.preventDefault()

    if (!documentId) {
      setError('Please upload a PDF first.')
      return
    }

    if (!question.trim()) {
      setError('Please enter a question.')
      return
    }

    setLoading(true)
    setError('')
    setChatResult(null)

    try {
      const response = await fetch(`${API}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document_id: documentId,
          question: question,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Chat request failed.')
      }

      setChatResult(data)
    } catch (err) {
      setError(err.message || 'Unable to get an answer.')
    } finally {
      setLoading(false)
    }
  }

  const handleSummary = async () => {
    if (!documentId) {
      setError('Please upload a PDF first.')
      return
    }

    setLoading(true)
    setError('')
    setSummary('')

    try {
      const response = await fetch(`${API}/summary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: documentId }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Summary generation failed.')
      }

      setSummary(data.summary)
    } catch (err) {
      setError(err.message || 'Unable to generate summary.')
    } finally {
      setLoading(false)
    }
  }

  const handleQuiz = async () => {
    if (!documentId) {
      setError('Please upload a PDF first.')
      return
    }

    setLoading(true)
    setError('')
    setQuiz('')

    try {
      const response = await fetch(`${API}/quiz`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: documentId }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Quiz generation failed.')
      }

      setQuiz(data.quiz)
    } catch (err) {
      setError(err.message || 'Unable to generate quiz.')
    } finally {
      setLoading(false)
    }
  }

  const selectTool = (tool) => {
    setActiveTool(tool)
    setError('')
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>KnowFlow <span>AI</span></h2>

        <button onClick={() => {
          setQuestion('')
          setChatResult(null)
          setSummary('')
          setQuiz('')
          setError('')
          setActiveTool('chat')
        }}>
          + New Chat
        </button>

        <nav>
          <p onClick={() => selectTool('chat')}>Dashboard</p>
          <p onClick={() => selectTool('upload')}>My Documents</p>
          <p onClick={() => selectTool('chat')}>AI Assistant</p>
          <p onClick={() => setError('Settings will be added later.')}>Settings</p>
        </nav>

        <div className="sidebar-bottom">
          AI Knowledge Workspace
        </div>
      </aside>

      <main className="main">
        <header>
          <span>KNOWLEDGE WORKSPACE</span>
          <h2>Your knowledge, powered by AI.</h2>
          <p>Upload documents, explore information and learn faster.</p>
        </header>

        <section className="upload-card">
          <h3>Upload your document</h3>
          <p>Select a PDF to get started with KnowFlow AI.</p>

          <input
            type="file"
            accept=".pdf,application/pdf"
            onChange={(event) => {
              setFile(event.target.files[0] || null)
              setError('')
              setResult(null)
              setDocumentId('')
              setChatResult(null)
              setSummary('')
              setQuiz('')
            }}
          />

          {file && <p>Selected: {file.name}</p>}

          <button onClick={handleUpload} disabled={loading}>
            {loading ? 'Please wait...' : 'Upload PDF'}
          </button>

          {result && (
            <div className="file-info">
              <h4>PDF Uploaded Successfully!</h4>
              <p>Filename: {result.filename}</p>
              <p>Total Pages: {result.total_pages}</p>
              <p>Total Chunks: {result.total_chunks}</p>
              <p>Document indexed and ready for AI.</p>

              <h4>Extracted Text</h4>
              <pre style={{ whiteSpace: 'pre-wrap' }}>
                {result.extracted_text || 'No readable text found.'}
              </pre>
            </div>
          )}
        </section>

        <section className="features">
          <h3>Explore AI Tools</h3>

          <div className="feature-grid">
            <div
              className="feature-card"
              onClick={() => selectTool('chat')}
              style={{ cursor: 'pointer' }}
            >
              <h3>AI Document Chat</h3>
              <p>Ask questions about your documents.</p>
            </div>

            <div
              className="feature-card"
              onClick={() => selectTool('summary')}
              style={{ cursor: 'pointer' }}
            >
              <h3>Smart Summary</h3>
              <p>Understand long documents quickly.</p>
            </div>

            <div
              className="feature-card"
              onClick={() => selectTool('quiz')}
              style={{ cursor: 'pointer' }}
            >
              <h3>AI Quiz Generator</h3>
              <p>Generate questions from your PDFs.</p>
            </div>

            <div className="feature-card">
              <h3>Document Compare</h3>
              <p>Coming soon.</p>
            </div>
          </div>
        </section>

        <section className="upload-card">
          <h3>AI Workspace</h3>

          <div style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            marginBottom: '20px'
          }}>
            <button onClick={() => selectTool('chat')}>AI Chat</button>
            <button onClick={() => selectTool('summary')}>Summary</button>
            <button onClick={() => selectTool('quiz')}>Generate Quiz</button>
          </div>

          {!documentId && (
            <p>Upload a PDF first to use the AI tools.</p>
          )}

          {activeTool === 'chat' && (
            <div>
              <h3>Chat with your PDF</h3>

              <form onSubmit={handleChat}>
                <input
                  type="text"
                  placeholder="Ask something about your PDF..."
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  style={{ width: '100%', padding: '12px', marginBottom: '12px' }}
                />

                <button type="submit" disabled={loading || !documentId}>
                  {loading ? 'Thinking...' : 'Ask AI'}
                </button>
              </form>

              {chatResult && (
                <div className="file-info">
                  <h4>AI Answer</h4>
                  <p style={{ whiteSpace: 'pre-wrap' }}>
                    {chatResult.answer}
                  </p>

                  <h4>Page Citations</h4>
                  <p>
                    {chatResult.citations?.length
                      ? chatResult.citations.map(page => `Page ${page}`).join(', ')
                      : 'No page citations available.'}
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTool === 'summary' && (
            <div>
              <h3>Smart PDF Summary</h3>
              <p>Generate a summary of your uploaded document.</p>

              <button
                onClick={handleSummary}
                disabled={loading || !documentId}
              >
                {loading ? 'Generating...' : 'Generate Summary'}
              </button>

              {summary && (
                <div className="file-info">
                  <h4>Document Summary</h4>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{summary}</p>
                </div>
              )}
            </div>
          )}

          {activeTool === 'quiz' && (
            <div>
              <h3>AI Quiz Generator</h3>
              <p>Create five MCQ questions from your uploaded PDF.</p>

              <button
                onClick={handleQuiz}
                disabled={loading || !documentId}
              >
                {loading ? 'Generating...' : 'Generate Quiz'}
              </button>

              {quiz && (
                <div className="file-info">
                  <h4>Your AI Generated Quiz</h4>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{quiz}</p>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="error" style={{ marginTop: '15px' }}>
              {error}
            </p>
          )}
        </section>
      </main>
    </div>
  )
}

export default App

