import type { ReactNode } from "react";
import type { JobListSort } from "../list-params";
import styles from "./jobs-records.module.css";

export function JobsTable({ sort, children }: { sort: JobListSort; children: ReactNode }) {
  return (
    <table className={styles.table} aria-label="Job results">
      <thead>
        <tr>
          <th scope="col" aria-sort={sort === "newest" ? "descending" : undefined}>
            Company <span className="sr-only">and date saved</span>
          </th>
          <th scope="col">Role</th>
          <th scope="col">Status</th>
          <th scope="col">Location</th>
          <th scope="col" aria-sort={sort === "followUpSoonest" ? "ascending" : undefined}>Reminder</th>
          <th scope="col" aria-sort={sort === "deadlineSoonest" ? "ascending" : undefined}>Deadline</th>
          <th scope="col"><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}
