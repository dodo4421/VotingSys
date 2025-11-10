// src/lib/eth.ts
import { BrowserProvider, Contract, Eip1193Provider } from 'ethers'
import Voting from './Voting.json' // 반드시 {"abi":[...]} 형태
import { CONTRACT_ADDRESS, CHAIN_ID_HEX } from './constants'

// ---- 타입 정의 ----
type EthereumProvider = Eip1193Provider & {
  isMetaMask?: boolean
  on?: (event: string, handler: (...args: any[]) => void) => void
  removeListener?: (event: string, handler: (...args: any[]) => void) => void
}

// ---- 내부 유틸 ----
function getEthereum(): EthereumProvider {
  if (typeof window === 'undefined') throw new Error('window is undefined')
  const eth = (window as any).ethereum as EthereumProvider | undefined
  if (!eth) throw new Error('MetaMask not found')
  return eth
}

async function getReadContract() {
  const ethereum = getEthereum()
  const provider = new BrowserProvider(ethereum)
  return new Contract(CONTRACT_ADDRESS, (Voting as any).abi, provider)
}

async function getWriteContract() {
  const ethereum = getEthereum()
  const provider = new BrowserProvider(ethereum)
  const signer = await provider.getSigner()
  return new Contract(CONTRACT_ADDRESS, (Voting as any).abi, signer)
}

// ---- 공개 함수들 ----

// 1️⃣ 메타마스크 연결
export async function connectWallet(): Promise<string | null> {
  const ethereum = getEthereum()
  const accs = (await ethereum.request({
    method: 'eth_requestAccounts',
  })) as string[]
  return accs?.[0] ?? null
}

// 2️⃣ 체인 전환 확인 (Sepolia)
export async function ensureChain(): Promise<void> {
  const ethereum = getEthereum()
  const current = (await ethereum.request({ method: 'eth_chainId' })) as string
  if (current?.toLowerCase() === CHAIN_ID_HEX) return

  try {
    await ethereum.request({
      method: 'wallet_switchEthereumChain',
      params: [{ chainId: CHAIN_ID_HEX }],
    })
  } catch (e: any) {
    if (e?.code === 4902) {
      await ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: CHAIN_ID_HEX,
            chainName: 'Sepolia Test Network',
            nativeCurrency: { name: 'SepoliaETH', symbol: 'ETH', decimals: 18 },
            rpcUrls: ['https://rpc.sepolia.org', 'https://sepolia.drpc.org'],
            blockExplorerUrls: ['https://sepolia.etherscan.io'],
          },
        ],
      })
    } else {
      throw e
    }
  }
}

// 3️⃣ 읽기 함수들
export async function getPhase(): Promise<number> {
  const c: any = await getReadContract()
  const ph = await c.phase()
  return Number(ph)
}

export async function getOwner(): Promise<string> {
  const c: any = await getReadContract()
  return await c.owner()
}

export type Candidate = { name: string; votes: bigint }

export async function listCandidates(): Promise<Candidate[]> {
  const c: any = await getReadContract()
  const list = (await c.candidates()) as Candidate[]
  return list
}

// 4️⃣ 쓰기 함수들 (트랜잭션 hash 반환)
export async function addCandidate(name: string): Promise<string> {
  if (!name.trim()) throw new Error('name is empty')
  const c: any = await getWriteContract()
  const tx = await c.addCandidate(name.trim())
  await tx.wait()
  return tx.hash as string
}

export async function startVoting(): Promise<string> {
  const c: any = await getWriteContract()
  const tx = await c.startVoting()
  await tx.wait()
  return tx.hash as string
}

export async function endVoting(): Promise<string> {
  const c: any = await getWriteContract()
  const tx = await c.endVoting()
  await tx.wait()
  return tx.hash as string
}

export async function vote(candidateId: number): Promise<string> {
  const c: any = await getWriteContract()
  const tx = await c.vote(candidateId)
  await tx.wait()
  return tx.hash as string
}

// 5️⃣ 이벤트 리스너
export function onAccountsChanged(cb: (acc: string | null) => void) {
  const ethereum = getEthereum()
  const handler = (accs: string[]) => cb(accs?.[0] ?? null)
  ethereum.on?.('accountsChanged', handler)
  return () => ethereum.removeListener?.('accountsChanged', handler as any)
}

export function onChainChanged(cb: (chainId: string) => void) {
  const ethereum = getEthereum()
  const handler = (cid: string) => cb(cid)
  ethereum.on?.('chainChanged', handler)
  return () => ethereum.removeListener?.('chainChanged', handler as any)
}
