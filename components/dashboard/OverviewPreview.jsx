'use client';
import {useState} from 'react';
import OrganicOverview from './OrganicOverview';
import styles from './overview-preview.module.css';

export default function OverviewPreview(){
 const [days,setDays]=useState(28);
 return <div className={styles.preview}>
  <nav className={styles.navigation} aria-label="Preview navigation">
   <a className={styles.brand} href="/dashboard"><span aria-hidden="true">↗</span> Organic Growth</a>
   <span className={styles.active}>Overview</span>
   <span className={styles.previewLabel}>Design preview · Owner only</span>
   <a className={styles.returnLink} href="/dashboard">Compare with current dashboard ↗</a>
  </nav>
  <main className={styles.content}><h1 className={styles.srOnly}>Overview design preview</h1><OrganicOverview days={days} setDays={setDays}/></main>
  <footer className={styles.footer}>Overview preview · Same reporting sources and calculations · Current dashboard unchanged</footer>
 </div>;
}
