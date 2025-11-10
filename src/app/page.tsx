'use client'
import { useEffect, useMemo, useState } from 'react'
import { CHAIN_ID_HEX, EXPLORER_TX } from '@/lib/constants'
import {
  addCandidate,
  connectWallet,
  endVoting,
  ensureChain,
  getOwner,
  getPhase,
  listCandidates,
  onAccountsChanged,
  onChainChanged,
  startVoting,
  vote,
} from '@/lib/eth'

const PHASE_LABEL = ['등록(관리자)', '투표중', '종료'] as const

export default function Page() {
  const [account, setAccount] = useState<string | null>(null)
  const [chainId, setChainId] = useState<string | null>(null)
  const [phase, setPhase] = useState<number>(0)
  const [owner, setOwner] = useState<string>('')
  const [cands, setCands] = useState<{ name: string; votes: bigint }[]>([])
  const [newName, setNewName] = useState('')
  const [pending, setPending] = useState(false)
  const [lastTx, setLastTx] = useState<string | null>(null)

  const isOwner = useMemo(
    () => owner && account && owner.toLowerCase() === account.toLowerCase(),
    [owner, account]
  )
  const isSepolia = chainId?.toLowerCase() === CHAIN_ID_HEX

  const refresh = async () => {
    setPending(true)
    try {
      await ensureChain()
      const [ph, own, list] = await Promise.all([
        getPhase(),
        getOwner(),
        listCandidates(),
      ])
      setPhase(Number(ph))
      setOwner(own)
      setCands(list)
    } finally {
      setPending(false)
    }
  }

  useEffect(() => {
    onAccountsChanged((acc) => setAccount(acc))
    onChainChanged((cid) => setChainId(cid))
    ;(async () => {
      try {
        const acc = await connectWallet()
        setAccount(acc)
        const cid = (window as any).ethereum
          ? await (window as any).ethereum.request({ method: 'eth_chainId' })
          : null
        setChainId(cid ?? null)
        await refresh()
      } catch {}
    })()
  }, [])

  const doAdd = async () => {
    if (!newName.trim()) return
    setPending(true)
    try {
      const h = await addCandidate(newName.trim())
      setLastTx(h)
      setNewName('')
      await refresh()
    } finally {
      setPending(false)
    }
  }
  const doStart = async () => {
    setPending(true)
    try {
      const h = await startVoting()
      setLastTx(h)
      await refresh()
    } finally {
      setPending(false)
    }
  }
  const doEnd = async () => {
    setPending(true)
    try {
      const h = await endVoting()
      setLastTx(h)
      await refresh()
    } finally {
      setPending(false)
    }
  }
  const doVote = async (idx: number) => {
    setPending(true)
    try {
      const h = await vote(idx)
      setLastTx(h)
      await refresh()
    } finally {
      setPending(false)
    }
  }

  return (
    <main className='p-6 max-w-3xl mx-auto'>
      <header className='flex items-center justify-between mb-4'>
        <h1 className='text-2xl font-bold'>92015415 장재원 전자투표 시스템</h1>
        <div className='text-sm'>
          {account ? (
            <span className='px-3 py-1 rounded-full bg-emerald-100 text-emerald-700'>
              {account.slice(0, 6)}…{account.slice(-4)}
            </span>
          ) : (
            <span className='px-3 py-1 rounded-full bg-red-100 text-red-700'>
              메타마스크 연결 필요
            </span>
          )}
        </div>
      </header>

      <section className='grid grid-cols-2 gap-4 mb-4'>
        <div className='p-4 rounded-2xl bg-white shadow'>
          <div className='text-xs text-gray-500'>Chain ID</div>
          <div className='font-mono'>{chainId ?? '-'}</div>
          {!isSepolia && (
            <p className='text-xs mt-2 text-red-500'>
              * Sepolia 네트워크로 전환해주세요.
            </p>
          )}
        </div>
        <div className='p-4 rounded-2xl bg-white shadow'>
          <div className='text-xs text-gray-500'>Phase</div>
          <div className='font-semibold'>{PHASE_LABEL[phase]}</div>
        </div>
      </section>

      {isOwner && (
        <section className='p-4 rounded-2xl bg-white shadow mb-4'>
          <h2 className='font-semibold mb-2'>관리자 패널</h2>
          {phase === 0 && (
            <div className='flex gap-2'>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder='후보 이름'
                className='px-3 py-2 border rounded-xl flex-1'
              />
              <button
                onClick={doAdd}
                disabled={pending}
                className='px-4 py-2 rounded-xl bg-black text-white'
              >
                후보 추가
              </button>
              <button
                onClick={doStart}
                disabled={pending || cands.length < 2}
                className='px-4 py-2 rounded-xl bg-indigo-600 text-white'
              >
                투표 시작
              </button>
            </div>
          )}
          {phase === 1 && (
            <button
              onClick={doEnd}
              disabled={pending}
              className='px-4 py-2 rounded-xl bg-rose-600 text-white'
            >
              투표 종료
            </button>
          )}
        </section>
      )}

      <section className='p-4 rounded-2xl bg-white shadow'>
        <h2 className='font-semibold mb-3'>후보 목록</h2>
        <div className='grid gap-2'>
          {cands.map((c, i) => (
            <div
              key={i}
              className='flex items-center justify-between border rounded-xl p-3'
            >
              <div>
                <div className='font-medium'>{c.name}</div>
                <div className='text-xs text-gray-500'>
                  votes: {c.votes.toString()}
                </div>
              </div>
              {phase === 1 ? (
                <button
                  onClick={() => doVote(i)}
                  disabled={pending}
                  className='px-3 py-1 rounded-lg bg-indigo-600 text-white'
                >
                  투표
                </button>
              ) : (
                <button disabled className='px-3 py-1 rounded-lg border'>
                  {PHASE_LABEL[phase]}
                </button>
              )}
            </div>
          ))}
          {cands.length === 0 && (
            <div className='text-sm text-gray-500'>등록된 후보가 없습니다.</div>
          )}
        </div>

        {lastTx && (
          <div className='mt-3 text-xs'>
            최근 트랜잭션:{' '}
            <a
              className='underline'
              target='_blank'
              href={`${EXPLORER_TX}${lastTx}`}
            >
              {lastTx.slice(0, 10)}…
            </a>
          </div>
        )}

        <div className='mt-4'>
          <button
            onClick={refresh}
            disabled={pending}
            className='px-3 py-1 rounded-lg border'
          >
            새로고침
          </button>
        </div>
      </section>
    </main>
  )
}
