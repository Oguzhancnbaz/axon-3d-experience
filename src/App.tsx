import { Experience } from './components/Experience'
import { useEngine } from './engine/useEngine'

function App() {
  useEngine()

  return (
    <>
      <Experience />
      <main className="relative grid min-h-svh place-items-center bg-transparent text-neutral-100">
        <h1 className="text-5xl font-semibold tracking-tight">Hackathon Frontend</h1>
      </main>
    </>
  )
}

export default App
