# 📝 Notoli

**A personal list application inspired by Notion**

Notoli is my personalized take on a list application, inspired by the
flexibility of Notion databases. It is designed so my wife, Diana, and I can
each use our lists in the way that works best for us, from a simple task
interface to a more structured view.

This JudeVerse app shares its [FullStackTemplate](https://github.com/VanillaIceCube/fullstack-template) foundation with [MacroMapper](https://github.com/VanillaIceCube/macromapper) and [Mera Mera no Mi Chest](https://github.com/VanillaIceCube/mera-mera-no-mi-chest).

## 🎬 Demo

https://github.com/user-attachments/assets/929ee496-2eb7-4bce-8b15-6010248e86b6

[Latest Release](https://github.com/VanillaIceCube/notoli/releases/latest)

## ✨ Features

- Organize tasks into boards and lists, drag them into order, and tap to check them off.
- Turn on Descriptive Tasks to set an assignee, priority, status, and due date.
- Share a board and open a notification to jump to the list a collaborator changed.
- Choose which boards and lists you see and when completed tasks disappear.
- Create an account with email, recover a password, and use ChatGPT to find or update tasks with your permission.

## 🔍 Feature Highlights

<details open>
<summary><strong>From Checklist to Task Details</strong></summary>

Turn on Descriptive Tasks in Settings to assign “Pack tortillas” and give it a deadline. Expand Ticket Record to see who created, updated, and closed the task.

<a href="https://github.com/user-attachments/assets/c7c2e98b-0904-4ac0-9362-3abd3104280b"><img src="https://github.com/user-attachments/assets/c7c2e98b-0904-4ac0-9362-3abd3104280b" width="260" alt="Task Details for Pack tortillas shows Diana as assignee, High priority, Complete status, and a December 5 due date."></a> <a href="https://github.com/user-attachments/assets/f1ea0ba0-6182-48d2-b06e-545e5d58fcf5"><img src="https://github.com/user-attachments/assets/f1ea0ba0-6182-48d2-b06e-545e5d58fcf5" width="260" alt="The expanded Ticket Record lists the board and list and shows who created, updated, and closed the task."></a>

</details>

<details>
<summary><strong>Follow a Shared Board</strong></summary>

When Diana checks off a task on the Campout board, Andrew can open the notification to return to their packing list.

<a href="https://github.com/user-attachments/assets/3f20edee-6ace-4df3-9023-7065e6227d7a"><img src="https://github.com/user-attachments/assets/3f20edee-6ace-4df3-9023-7065e6227d7a" width="260" alt="The Campout board lists Andrew as owner and Diana as a collaborator."></a> <a href="https://github.com/user-attachments/assets/1ee56de0-6ef6-4c2f-ae06-72198bdf5548"><img src="https://github.com/user-attachments/assets/1ee56de0-6ef6-4c2f-ae06-72198bdf5548" width="260" alt="Andrew’s notification panel shows that Diana completed Pack tortillas on the Breakfast tacos list."></a>

</details>

<details>
<summary><strong>Ask What’s Left to Pack</strong></summary>

Ask ChatGPT for the open tasks on the shared board. The result reflects the same checklist you see on your phone.

<a href="https://github.com/user-attachments/assets/6da4e548-1498-487e-91b9-2a246ba08920"><img src="https://github.com/user-attachments/assets/6da4e548-1498-487e-91b9-2a246ba08920" width="900" alt="The get_tasks response lists Tent stakes and Camp stove. Andrew’s Notoli list shows both items open and Spare headlamp batteries checked off."></a>

</details>

## 🚀 Tech Stack

- **Frontend:** React, Vite, and Material UI.
- **Backend:** Django REST Framework and JWT authentication.
- **Development and Hosting:** Docker, Nginx, and GitHub Actions.

## 📚 Documentation

- **[Architecture](docs/ARCHITECTURE.md):** See how the components fit together.
- **[Agent guide](AGENTS.md):** Follow the working agreements.
- **[Backend](backend/README.md):** Explore the APIs.
- **[MCP](backend/apps/mcp/README.md):** Explore the tools and permissions.
- **[Frontend](frontend/README.md):** Build and test the UI.
- **[Deployment](deploy/README.md):** Run Docker locally and release the app.
- **[Tickets](docs/TICKETS.md):** Write and update tickets.
- **[Setup](docs/SETUP.md):** Configure the repository.
- **[Workflows](docs/WORKFLOWS.md):** Follow the pipelines.
- **[Maintenance](docs/MAINTENANCE.md):** Maintain the automation.
- **[Changelog](CHANGELOG.md):** See what changed.

## ✍️ A Note from the Author

> Okay, so a long time ago, I got really into Notion, then I built an entire dashboard with multiple pages and views, primarily for task tracking, and onboarded Diana and I. And we were happily using it for like 4 months, before Notion told us we ran out of our 'free blocks'. At that point, I had personally sunk in embarrassingly, 10s of hours creating and setting everything up. And Diana liked it for now, so we were like. Well, we can't just chuck it away, we like it, so we both paid for premium, so we could have accounts. Anyways that was like $20 a month :/.
>
> I said, no worries wifey, I recently created and deployed my personal website. I can make us a shared-todo list application no problem! Took maybe like 9 months 😢. And THUS, NOTOLI was born.
>
> The main premise was that I wanted to create a shared todo-list application with multiple views! A more minimalistic view for Diana, and a more detail that I really want view for me!
>
> Anyways, the views didn't happen. What really happened was I got the basics of the todo list happening, with shared workspaces, then battled with deployment, ci/cd, buying my domain, sshing in to find stuff on fire, nuking the database a couple times, learning that I can't run off of the smallest vm digital ocean had to offer, oh, I learned docker, so that was neat. Yeah, basically, my personal site was deployed via app services, which just pointed at a repo. And that would've been $7 per app service. For personal apps, which are meant for really just my wife and I. So that made no sense. I had to learn docker, and then purchase a droplet (a VM), to host all those containers. Much more price efficient, but also made me want to rip my hair out.
>
> Anyways, it's deployed and works! And Diana and I use it today! Check it out!
>
> - [https://notoli.judeandrewalaba.com](https://notoli.judeandrewalaba.com)

## 📜 License

[Modified MIT License (Non-Commercial Use Only)](LICENSE.md).
Commercial use requires separate permission from the copyright holder.
