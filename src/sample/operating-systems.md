# Unit 1: Processes and threads

## Process concept

A process is a program in execution. A program is only a file on the disk, while a process has a program counter, registers, a stack and memory of its own. Several processes can run the same program at the same time. For example, two browser windows may be two processes of one program.

The operating system keeps one record for every process. A process control block is a data structure that stores the state, the program counter, the registers, the priority and the open files of a process. When the process stops running, its details are saved in this block, so that it can go on later from the same point.

## States of a process

A process passes through these states during its life:

- New: the process is being created.
- Ready: the process waits for the CPU.
- Running: the CPU executes the instructions of the process.
- Waiting: the process waits for an event, such as the end of an input operation.
- Terminated: the process has finished.

## Context switch

A context switch is the act of saving the state of one process and loading the saved state of another. It is pure overhead, because the CPU does no useful work during the switch. The time of a context switch depends on the memory speed and on the number of registers that must be copied. A system that switches too often spends much of its time on overhead.

## Threads

A thread is the smallest unit of execution inside a process. Threads of one process share its code, data and open files, but each thread has its own stack, registers and program counter. Creating a thread is faster than creating a process, because no new memory has to be set up. For example, a word processor may use one thread to show the text and another to check the spelling.

## Advantages of threads

- The program stays responsive while one thread waits.
- Threads share memory without extra work.
- Creating and switching threads is cheap.
- Threads can run in parallel on several cores.

# Unit 2: CPU scheduling

## Scheduling concepts

CPU scheduling is the choice of the process in the ready queue that gets the CPU next. The dispatcher is the module that gives control of the CPU to the chosen process. Dispatch latency is the time that the dispatcher needs to stop one process and start another.

Preemptive scheduling is a method in which the operating system can take the CPU away from a running process. Non-preemptive scheduling is a method in which a process keeps the CPU until it finishes or waits. Preemptive scheduling gives better response, whereas non-preemptive scheduling has less overhead.

## Scheduling criteria

- CPU utilisation: the share of time in which the CPU is busy.
- Throughput: the number of processes completed in a unit of time.
- Turnaround time: the time from the arrival of a process to its completion.
- Waiting time: the time that a process spends in the ready queue.
- Response time: the time from a request to the first answer.

## First come first serve scheduling

First come first serve scheduling is an algorithm that runs processes in the order of their arrival. It is simple and uses a queue. It suffers from the convoy effect. The convoy effect is a situation in which many short processes wait behind one long process. The average waiting time is therefore often high.

## Shortest job first scheduling

Shortest job first scheduling is an algorithm that picks the process with the smallest CPU burst. It gives the least average waiting time for a given set of processes. The length of the next burst is not known in advance, so it has to be estimated from earlier bursts. Long processes may starve if short ones keep arriving.

## Round robin scheduling

Round robin scheduling is a preemptive algorithm that gives every process a small slice of CPU time in turn. The time quantum is the length of this slice, and it is usually between 10 and 100 milliseconds. If the time quantum is too large, round robin behaves like first come first serve. If the time quantum is too small, context switches take up most of the time. Round robin gives good response time, which suits systems with many users.

# Unit 3: Deadlocks

## Deadlock

A deadlock is a situation in which a set of processes is blocked because each process holds a resource and waits for a resource held by another. None of the processes can go on, and none of them releases what it holds. For example, process A holds the printer and waits for the scanner, while process B holds the scanner and waits for the printer.

## Necessary conditions for deadlock

A deadlock can happen only when these four conditions hold at the same time:

- Mutual exclusion: only one process can use a resource at a time.
- Hold and wait: a process holds one resource and waits for others.
- No preemption: a resource cannot be taken away by force.
- Circular wait: the processes wait for each other in a closed chain.

## Deadlock prevention

Deadlock prevention is a set of methods that make at least one of the necessary conditions impossible. Hold and wait can be avoided if a process asks for all its resources at once. Circular wait can be avoided by numbering the resources and asking for them only in increasing order. Prevention is safe, but it often leads to low use of the resources.

## Deadlock avoidance

Deadlock avoidance is a method in which the system checks every request and grants it only if the system stays in a safe state. A safe state is a state in which the system can finish all processes in some order. The banker's algorithm is a deadlock avoidance algorithm that compares the largest possible need of each process with the free resources. Avoidance allows more use of the resources than prevention, but every process must state its largest need in advance.

## Resource allocation graph

A resource allocation graph is a directed graph that shows which process holds a resource and which process waits for one. An edge from a process to a resource is a request, and an edge from a resource to a process is an assignment. If every resource has a single instance, a cycle in the graph means that there is a deadlock.

# Unit 4: Memory management

## Paging

Paging is a memory management scheme that divides the logical memory into blocks of equal size called pages. A frame is a block of physical memory of the same size as a page. The page table is a table that stores the frame number of every page of a process. Paging removes external fragmentation, because any free frame can be used for any page. The last page of a process is often not full, and that causes internal fragmentation.

## Segmentation

Segmentation is a memory management scheme that divides a program into segments of different size, such as code, data and stack. Each segment has a base address and a limit. Segmentation follows the way a programmer sees a program, whereas paging is not visible to the programmer. Segmentation can lead to external fragmentation.

## Fragmentation

Internal fragmentation is memory that is wasted inside an allocated block. External fragmentation is free memory that is split into many small pieces, so that a large request cannot be met. Compaction is a technique that moves the used blocks together, so that the free memory becomes one large block.

## Virtual memory

Virtual memory is a technique that lets a process run even when only a part of it is in physical memory. Demand paging is a method that loads a page only when it is needed. A page fault is an event that occurs when a process uses a page that is not in memory. The operating system then finds the page on the disk, loads it into a free frame, updates the page table and starts the instruction again. Thrashing is a condition in which a system spends more time on swapping pages than on running processes.

## Review questions

1. Three processes arrive at time 0 with CPU bursts of 24, 3 and 3 milliseconds. Calculate the average waiting time with first come first serve scheduling. (5)
2. A system uses pages of 4 KB. Find the page number and the offset for the logical address 10000. (4)
3. Draw the Gantt chart of round robin scheduling for bursts of 5, 3 and 8 milliseconds with a time quantum of 2 milliseconds. (5)
4. Is a system with a cycle in its resource allocation graph always in a deadlock? Justify your answer. (4)
