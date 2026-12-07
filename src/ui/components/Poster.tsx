import type { ReactNode } from 'react';
import { useT } from '../useT';
import { Tile } from './Tile';

const Row = ({ kinds }: { kinds: number[] }) => (
  <span className="mini-row">{kinds.map((k, i) => <Tile key={i} kind={k} />)}</span>
);

/** The visual guide: tile families, actions, Easy vs Real, controls. Shared by the pre-game screen and the Help modal. */
export function Poster({ aside }: { aside?: ReactNode }) {
  const t = useT();
  return (
    <main className="poster">
      <header className="poster-head">
        <span className="brush">麻將</span>
        <h1>{t('helpTitle')}</h1>
        <p>{t('helpSub')}</p>
      </header>

      <section className="poster-col">
        <h2>{t('theTiles')}</h2>
        <div className="fam"><Row kinds={[0, 1, 8]} /><div>{t('famWan')}</div></div>
        <div className="fam"><Row kinds={[9, 10, 11, 17]} /><div>{t('famTiao')}</div></div>
        <div className="fam"><Row kinds={[18, 19, 26]} /><div>{t('famTong')}</div></div>
        <div className="fam"><Row kinds={[27, 28, 29, 30, 31, 32, 33]} /><div>{t('famHonor')}</div></div>
        <div className="fam"><Row kinds={[34, 38]} /><div>{t('famBonus')}</div></div>
      </section>

      <section className="poster-col">
        <h2>{t('whatYouCanDo')}</h2>
        <div className="act"><Row kinds={[2, 3, 4]} /><div>{t('actChow')}</div></div>
        <div className="act"><Row kinds={[22, 22, 22]} /><div>{t('actPong')}</div></div>
        <div className="act"><Row kinds={[31, 31, 31, 31]} /><div>{t('actKong')}</div></div>
        <div className="act win"><Row kinds={[0, 1, 2, 9, 9, 9, 20, 21, 22, 31, 31, 31, 27, 27]} /><div>{t('actHu')}</div></div>
        <p className="rule-note">{t('priorityNote')}</p>
      </section>

      <section className="poster-col">
        <h2>{t('modesTitle')}</h2>
        <div className="mode-help easy">
          <span className="swatches"><i className="s-chow" /><i className="s-pong" /><i className="s-kong" /><i className="s-hu" /></span>
          <p>{t('modeEasyHelp')}</p>
        </div>
        <div className="mode-help real"><p>{t('modeRealHelp')}</p></div>
        <h2>{t('controlsTitle')}</h2>
        <p className="rule-note">{t('controlsText')}</p>
        {aside}
      </section>
    </main>
  );
}
