import { Link } from 'react-router-dom';

export default function About() {
  return (
    <div className="wrap page prose">
      <h1>About Amara</h1>
      <p>
        Amara is a full-stack home-services marketplace, designed and built by Aaryan Krishna with React, Node
        and PostgreSQL. Customers compare providers and book a time, and providers run their jobs from their
        own dashboard.
      </p>
      <h2>The problem it works on</h2>
      <p>
        Finding someone to fix a tap usually means calling three people to ask what they charge and when they
        are free. Amara puts both answers side by side. Each provider sets their own prices, and their
        day is drawn to scale so you can see the gaps.
      </p>
      <h2>What was hard</h2>
      <h3>Two people booking the same hour</h3>
      <p>
        Checking for a free slot and then saving it leaves a moment when two requests can both pass the check.
        Here the database itself refuses overlapping bookings, so one request wins and the other is asked to
        pick again.
      </p>
      <h3>Who can see what</h3>
      <p>
        Customers see only their own bookings, and providers only theirs. An address and phone number reach the
        provider after they accept, and are hidden again once the job is done.
      </p>
      <h3>Reviews you can believe</h3>
      <p>Only the customer of a completed job can review it, once. Ratings are worked out from those reviews.</p>
      <h2>Under the hood</h2>
      <p>
        The code is on <a href="https://github.com/aaryan-codes56/amara-home-service">GitHub</a>, with the
        design decisions explained. The marketplace comes loaded with sample providers and reviews, so every
        feature can be tried straight away. Questions are welcome on the <Link to="/contact">contact page</Link>.
      </p>
    </div>
  );
}
