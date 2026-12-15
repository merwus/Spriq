import { useState } from "react";

type Tab = 'sprints' | 'defense' | 'profile';

export function App() {
  const [activeTab, setActiveTab] = useState<Tab>('sprints')

  return (
    <div className="phone-shell">
      <header
        style = {{
          padding: '16px',
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <strong style={{
          fontSize: '20px',
          color: '#4f46e5',
        }}>Spriq</strong>
        <span style={{
          fontSize: '12px',
          color: '#64748b',
        }}>FREE</span>

      </header>
      
      <main style={{
        flex: 1, 
        padding: '16px',
      }}>
        {activeTab === 'sprints' && (
          <div>
            <h2>Интеллектуальные спринты</h2>
            <p style = {{ color: '#64748b', marginTop:'6px'}}>
              Выбери тренировку или подготовку к защите
            </p>
          </div>

        )}
        {activeTab === 'defense' && (
          <div>
            <h2>Защита работ с ИИ-помощником</h2>
            <p style = {{ color: '#64748b', marginTop:'6px'}}>
              Здесь будет загрузка работы и вопросы от Qwen
            </p>
          </div>

        )}
        {activeTab === 'profile' && (
          <div>
            <h2>Профиль</h2>
            <p style = {{ color: '#64748b', marginTop:'6px'}}>
              Статистика и переключатель Spriq Pro
            </p>
          </div>

        )}
        </main>
        <nav
          style = {{
            display: 'flex',
            backgroundColor: '#ffffff',
            borderTop: '1px solid #e2e8f0',
          }}
        >
          <button
            onClick={() => setActiveTab('sprints')}
            style={{
              flex: '1',
              padding: '14px 8px',
              border: 'none',
              backgroundColor: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'sprints' ? 700 : 400,
              color: activeTab === 'sprints' ? '#4f46e5' : '#64748b',
            }}
          >
            Спринты
          </button>
          <button
            onClick={() => setActiveTab('defense')}
            style={{
              flex: '1',
              padding: '14px 8px',
              border: 'none',
              backgroundColor: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'defense' ? 700 : 400,
              color: activeTab === 'defense' ? '#4f46e5' : '#64748b',
            }}
          >
            Защита
          </button>
          <button
            onClick={() => setActiveTab('profile')}
            style={{
              flex: '1',
              padding: '14px 8px',
              border: 'none',
              backgroundColor: 'none',
              cursor: 'pointer',
              fontWeight: activeTab === 'profile' ? 700 : 400,
              color: activeTab === 'profile' ? '#4f46e5' : '#64748b',
            }}
          >
            Профиль
          </button>
        </nav>
    </div>
  );
}


export default App;
